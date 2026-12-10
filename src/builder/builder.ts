/**
 * 受校验字体包构建与校验核心：
 * 从冻结字体源目录和配方生成可复现、防覆盖且经字节/SHA-256/SFNT 元数据校验的字体包目录。
 */
import { randomUUID } from "node:crypto";
import {
  lstat,
  mkdir,
  readFile,
  readdir,
  realpath,
  rename,
  rm,
  writeFile
} from "node:fs/promises";
import {
  dirname,
  join,
  relative,
  resolve,
  sep
} from "node:path";
import {
  isContainedPath,
  normalizePosixSegments,
  readTrustedFile,
  resolveTrustedDirectory,
  sha256Hex
} from "../internal/fs-trust.js";
import {
  discoverFontPacks,
  fontPackManifestSchema,
  readInstalledFontPackAsset,
  type FontPackManifest,
  type InstalledFontPack
} from "../index.js";
import { fontPackRecipeSchema, type FontPackRecipe } from "./recipe.js";

const MAXIMUM_RECIPE_BYTES = 256 * 1024;
const MAXIMUM_NOTICE_BYTES = 256 * 1024;

export interface FontInspectionSource {
  family: string;
  aliases: string[];
  source: string;
  weight: number;
  style: "normal" | "italic";
  license: string;
  content: Uint8Array;
}

export interface InspectedFontResult {
  fingerprint: string;
  metadata: {
    signature: string;
    family: string;
    subfamily: string;
    weightClass: number;
    permission: string;
    postscriptName?: string | undefined;
  };
}

/** 可注入的字形 SFNT 元数据校验器（未提供时动态解析可选 peer `@tidaltolabs/markdown-docx/engine`） */
export type FontMetadataInspector = (
  sources: FontInspectionSource[]
) => Promise<InspectedFontResult[]>;

export interface BuildFontPackOptions {
  recipePath: string;
  sourceRoot: string;
  outputRoot: string;
  reportPath?: string | undefined;
  /** 可选自定义字形元数据校验函数 */
  inspectFonts?: FontMetadataInspector | undefined;
}

export interface VerifyFontPackOptions {
  root: string;
  /** 可选宿主应用版本；省略时不做 compatibility 区间过滤 */
  appVersion?: string | undefined;
  packId: string;
  packVersion: string;
  /** 可选自定义字形元数据校验函数 */
  inspectFonts?: FontMetadataInspector | undefined;
}

export interface FontPackBuildReport {
  recipeSha256?: string | undefined;
  packId: string;
  packVersion: string;
  outputDirectory: string;
  unchanged: boolean;
  packFingerprint: string;
  registryFingerprint: string;
  totalBytes: number;
  faces: Array<{
    id: string;
    targets: string[];
    weight: number;
    style: "normal" | "italic";
    family: string;
    subfamily: string;
    postscriptName?: string | undefined;
    permission: "installable" | "editable";
    webSha256: string;
    docxSha256: string;
  }>;
}

function normalizeText(content: string) {
  return content.replaceAll("\r\n", "\n").replaceAll("\r", "\n");
}

async function resolveInspector(
  customInspector?: FontMetadataInspector
): Promise<FontMetadataInspector> {
  if (customInspector) {
    return customInspector;
  }
  try {
    const engine = await import("@tidaltolabs/markdown-docx/engine");
    if (typeof engine.prepareDocxFonts !== "function") {
      throw new Error("未导出 prepareDocxFonts");
    }
    return engine.prepareDocxFonts as FontMetadataInspector;
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(
      `构建或验证字体包需要 @tidaltolabs/markdown-docx/engine（或通过 inspectFonts 注入自定义校验器）：${detail}`
    );
  }
}

async function readRecipe(recipePath: string) {
  const absolutePath = resolve(recipePath);
  const status = await lstat(absolutePath);
  if (
    status.isSymbolicLink() ||
    !status.isFile() ||
    status.size > MAXIMUM_RECIPE_BYTES
  ) {
    throw new Error(`字体包配方无效或过大：${absolutePath}`);
  }
  const realRecipePath = await realpath(absolutePath);
  const recipeDirectory = await resolveTrustedDirectory(dirname(realRecipePath));
  if (!isContainedPath(recipeDirectory, realRecipePath)) {
    throw new Error(`字体包配方路径越界：${absolutePath}`);
  }
  const content = await readFile(realRecipePath);
  return {
    recipe: fontPackRecipeSchema.parse(JSON.parse(content.toString("utf8")) as unknown),
    recipeDirectory,
    recipeSha256: sha256Hex(content)
  };
}

function assertWoff2(content: Uint8Array, path: string) {
  if (
    content.byteLength < 4 ||
    String.fromCharCode(...content.subarray(0, 4)) !== "wOF2"
  ) {
    throw new Error(`Web 字体不是 WOFF2：${path}`);
  }
}

function assertTrueType(content: Uint8Array, path: string) {
  if (
    content.byteLength < 4 ||
    content[0] !== 0 ||
    content[1] !== 1 ||
    content[2] !== 0 ||
    content[3] !== 0
  ) {
    throw new Error(`DOCX 字体不是原生静态 TrueType：${path}`);
  }
}

function assertPreparedFont(
  font: InspectedFontResult,
  recipe: FontPackRecipe,
  face: FontPackRecipe["faces"][number],
  kind: "web" | "docx"
) {
  if (font.metadata.family !== recipe.internalFamily) {
    throw new Error(
      `${kind} 字体内部家族不匹配：${font.metadata.family} != ${recipe.internalFamily}`
    );
  }
  if (font.metadata.weightClass !== face.weight) {
    throw new Error(
      `${kind} 字体内部字重不匹配：${font.metadata.weightClass} != ${face.weight}`
    );
  }
  if (font.metadata.permission !== "installable" && font.metadata.permission !== "editable") {
    throw new Error(`${kind} 字体不允许文档嵌入`);
  }
  if (kind === "docx" && font.metadata.signature !== "\u0000\u0001\u0000\u0000") {
    throw new Error("DOCX 字体解码后不是 TrueType SFNT");
  }
}

async function prepareRecipeAssets(
  recipe: FontPackRecipe,
  sourceRoot: string,
  inspectFonts: FontMetadataInspector
) {
  const assets = await Promise.all(
    recipe.faces.map(async (face) => {
      const [{ content: web }, { content: docx }] = await Promise.all([
        readTrustedFile(sourceRoot, face.web.source, {
          expectedBytes: face.web.bytes,
          expectedSha256: face.web.sha256
        }),
        readTrustedFile(sourceRoot, face.docx.source, {
          expectedBytes: face.docx.bytes,
          expectedSha256: face.docx.sha256
        })
      ]);
      assertWoff2(web, face.web.source);
      assertTrueType(docx, face.docx.source);
      return { face, web, docx };
    })
  );
  const createSources = (kind: "web" | "docx"): FontInspectionSource[] =>
    assets.map(({ face, web, docx }) => ({
      family: recipe.internalFamily,
      aliases: [...face.targets],
      source: face[kind].source,
      weight: face.weight,
      style: face.style,
      license: recipe.license,
      content: kind === "web" ? web : docx
    }));
  const [webFonts, docxFonts] = await Promise.all([
    inspectFonts(createSources("web")),
    inspectFonts(createSources("docx"))
  ]);
  for (const [index, item] of assets.entries()) {
    const webFont = webFonts[index];
    const docxFont = docxFonts[index];
    if (!webFont || !docxFont) {
      throw new Error("字体元数据验证结果不完整");
    }
    assertPreparedFont(webFont, recipe, item.face, "web");
    assertPreparedFont(docxFont, recipe, item.face, "docx");
    if (docxFont.fingerprint !== item.face.docx.sha256) {
      throw new Error(
        `DOCX 字体需要规范化后才能使用，不是冻结的原生静态资产：${item.face.docx.source}`
      );
    }
    if (
      webFont.metadata.family !== docxFont.metadata.family ||
      webFont.metadata.weightClass !== docxFont.metadata.weightClass ||
      webFont.metadata.subfamily !== docxFont.metadata.subfamily
    ) {
      throw new Error(`Web 与 DOCX 字体元数据不一致：${item.face.id}`);
    }
  }
  return assets.map((item, index) => ({
    ...item,
    metadata: docxFonts[index]!.metadata
  }));
}

function createManifest(
  recipe: FontPackRecipe,
  licenseContent: Uint8Array
): FontPackManifest {
  return fontPackManifestSchema.parse({
    manifestVersion: recipe.manifestVersion,
    id: recipe.id,
    version: recipe.version,
    name: recipe.name,
    description: recipe.description,
    license: recipe.license,
    licenseFile: recipe.licensePath,
    licenseSha256: sha256Hex(licenseContent),
    licenseBytes: licenseContent.byteLength,
    compatibility: recipe.compatibility,
    faces: recipe.faces.map((face) => ({
      id: face.id,
      targets: face.targets,
      weight: face.weight,
      style: face.style,
      web: {
        path: face.web.path,
        format: "woff2",
        bytes: face.web.bytes,
        sha256: face.web.sha256
      },
      docx: {
        path: face.docx.path,
        format: "truetype",
        bytes: face.docx.bytes,
        sha256: face.docx.sha256
      }
    }))
  });
}

async function writePackFile(root: string, path: string, content: Uint8Array | string) {
  const target = resolve(root, ...normalizePosixSegments(path));
  if (!isContainedPath(root, target)) {
    throw new Error(`输出路径越过字体包目录：${path}`);
  }
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, content);
}

async function directoryFingerprint(root: string) {
  const files: Array<{ path: string; sha256: string }> = [];
  async function visit(directory: string) {
    for (const entry of (await readdir(directory, { withFileTypes: true })).sort(
      (left, right) => left.name.localeCompare(right.name, "en")
    )) {
      const target = join(directory, entry.name);
      if (entry.isSymbolicLink()) {
        throw new Error(`字体包输出包含符号链接：${target}`);
      }
      if (entry.isDirectory()) {
        await visit(target);
      } else if (entry.isFile()) {
        files.push({
          path: relative(root, target).split(sep).join("/"),
          sha256: sha256Hex(await readFile(target))
        });
      } else {
        throw new Error(`字体包输出包含不支持的文件类型：${target}`);
      }
    }
  }
  await visit(root);
  return sha256Hex(JSON.stringify(files));
}

async function installStagedPack(stagePack: string, outputRoot: string, recipe: FontPackRecipe) {
  const idDirectory = resolve(outputRoot, recipe.id);
  const finalDirectory = resolve(idDirectory, recipe.version);
  await mkdir(idDirectory, { recursive: true });
  try {
    const existing = await lstat(finalDirectory);
    if (existing.isSymbolicLink() || !existing.isDirectory()) {
      throw new Error(`同版本目标不是普通目录：${finalDirectory}`);
    }
    const [existingFingerprint, stagedFingerprint] = await Promise.all([
      directoryFingerprint(finalDirectory),
      directoryFingerprint(stagePack)
    ]);
    if (existingFingerprint !== stagedFingerprint) {
      throw new Error(
        `拒绝覆盖内容不同的已发行字体包版本：${recipe.id}@${recipe.version}`
      );
    }
    return { directory: finalDirectory, unchanged: true };
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") {
      await rename(stagePack, finalDirectory);
      return { directory: finalDirectory, unchanged: false };
    }
    throw error;
  }
}

async function validateInstalledPack(
  pack: InstalledFontPack,
  expectedVersion: string,
  inspectFonts: FontMetadataInspector
) {
  if (pack.version !== expectedVersion) {
    throw new Error(`字体包版本不匹配：${pack.version} != ${expectedVersion}`);
  }
  const contents = await Promise.all(
    pack.faces.map(async (face) => {
      const [web, docx] = await Promise.all([
        readInstalledFontPackAsset(face.web),
        readInstalledFontPackAsset(face.docx)
      ]);
      assertWoff2(web, face.web.path);
      assertTrueType(docx, face.docx.path);
      return { face, web, docx };
    })
  );
  const createSources = (kind: "web" | "docx"): FontInspectionSource[] =>
    contents.map(({ face, web, docx }) => ({
      family: face.targets[0]!,
      aliases: face.targets.slice(1),
      source: face[kind].absolutePath,
      weight: face.weight,
      style: face.style,
      license: pack.license,
      content: kind === "web" ? web : docx
    }));
  const [webFonts, docxFonts] = await Promise.all([
    inspectFonts(createSources("web")),
    inspectFonts(createSources("docx"))
  ]);
  for (const [index, font] of docxFonts.entries()) {
    const face = pack.faces[index]!;
    const webFont = webFonts[index];
    if (
      !webFont ||
      font.metadata.signature !== "\u0000\u0001\u0000\u0000" ||
      font.metadata.weightClass !== face.weight ||
      font.fingerprint !== face.docx.sha256 ||
      webFont.metadata.family !== font.metadata.family ||
      webFont.metadata.subfamily !== font.metadata.subfamily ||
      webFont.metadata.weightClass !== font.metadata.weightClass
    ) {
      throw new Error(`已安装字体包元数据不匹配：${face.id}`);
    }
  }
  return docxFonts;
}

/** 验证指定已安装字体包的清单结构、资产 SHA-256 与 SFNT 元数据一致性 */
export async function verifyFontPack(
  options: VerifyFontPackOptions
): Promise<FontPackBuildReport> {
  const inspectFonts = await resolveInspector(options.inspectFonts);
  const result = await discoverFontPacks({
    roots: [options.root],
    appVersion: options.appVersion
  });
  const blocking = result.diagnostics.filter((item) => item.severity !== "info");
  if (blocking.length > 0) {
    throw new Error(
      `字体包注册验证失败：${blocking.map((item) => `${item.code} ${item.message}`).join("；")}`
    );
  }
  const pack = result.packs.find((item) => item.id === options.packId);
  if (!pack) {
    throw new Error(`未发现字体包：${options.packId}`);
  }
  const fonts = await validateInstalledPack(pack, options.packVersion, inspectFonts);
  return {
    packId: pack.id,
    packVersion: pack.version,
    outputDirectory: pack.directory,
    unchanged: true,
    packFingerprint: pack.fingerprint,
    registryFingerprint: result.fingerprint,
    totalBytes: pack.faces.reduce(
      (total, face) => total + face.web.bytes + face.docx.bytes,
      pack.licenseBytes
    ),
    faces: pack.faces.map((face, index) => ({
      id: face.id,
      targets: [...face.targets],
      weight: face.weight,
      style: face.style,
      family: fonts[index]!.metadata.family,
      subfamily: fonts[index]!.metadata.subfamily,
      ...(fonts[index]!.metadata.postscriptName
        ? { postscriptName: fonts[index]!.metadata.postscriptName }
        : {}),
      permission: fonts[index]!.metadata.permission as "installable" | "editable",
      webSha256: face.web.sha256,
      docxSha256: face.docx.sha256
    }))
  };
}

/** 从配方与冻结字体源构建标准目录结构的字体包，并自动验证 */
export async function buildFontPack(
  options: BuildFontPackOptions
): Promise<FontPackBuildReport> {
  const inspectFonts = await resolveInspector(options.inspectFonts);
  const { recipe, recipeDirectory, recipeSha256 } = await readRecipe(
    options.recipePath
  );
  const sourceRoot = await resolveTrustedDirectory(options.sourceRoot);
  const [{ content: licenseText }, { content: noticeText }, assets] = await Promise.all([
    readTrustedFile(recipeDirectory, recipe.licenseSource, {
      expectedBytes: recipe.licenseBytes
    }),
    readTrustedFile(recipeDirectory, recipe.noticeSource, {
      maximumBytes: MAXIMUM_NOTICE_BYTES
    }),
    prepareRecipeAssets(recipe, sourceRoot, inspectFonts)
  ]);
  const normalizedLicense = new TextEncoder().encode(
    normalizeText(new TextDecoder().decode(licenseText))
  );
  if (
    normalizedLicense.byteLength !== recipe.licenseBytes ||
    sha256Hex(normalizedLicense) !== recipe.licenseSha256
  ) {
    throw new Error("字体许可证大小或 SHA-256 与配方不匹配");
  }
  const manifest = createManifest(recipe, normalizedLicense);
  const outputRoot = resolve(options.outputRoot);
  await mkdir(outputRoot, { recursive: true });
  const stageRoot = resolve(
    dirname(outputRoot),
    `.font-pack-stage-${recipe.id}-${randomUUID()}`
  );
  const stagePack = resolve(stageRoot, recipe.id, recipe.version);
  await mkdir(stagePack, { recursive: true });
  try {
    await Promise.all([
      writePackFile(stagePack, recipe.licensePath, normalizedLicense),
      writePackFile(
        stagePack,
        recipe.noticePath,
        normalizeText(new TextDecoder().decode(noticeText))
      ),
      ...assets.flatMap((item) => [
        writePackFile(stagePack, item.face.web.path, item.web),
        writePackFile(stagePack, item.face.docx.path, item.docx)
      ])
    ]);
    await writePackFile(
      stagePack,
      "font-pack.json",
      `${JSON.stringify(manifest, null, 2)}\n`
    );
    const stagedRegistry = await discoverFontPacks({
      roots: [stageRoot],
      appVersion: recipe.compatibility.minimumAppVersion
    });
    const stagedBlocking = stagedRegistry.diagnostics.filter(
      (item) => item.severity !== "info"
    );
    if (stagedBlocking.length > 0 || stagedRegistry.packs.length !== 1) {
      throw new Error(
        `暂存字体包注册验证失败：${stagedBlocking
          .map((item) => `${item.code} ${item.message}`)
          .join("；")}`
      );
    }
    const installed = await installStagedPack(stagePack, outputRoot, recipe);
    const report = await verifyFontPack({
      root: outputRoot,
      appVersion: recipe.compatibility.minimumAppVersion,
      packId: recipe.id,
      packVersion: recipe.version,
      inspectFonts
    });
    const finalReport: FontPackBuildReport = {
      ...report,
      recipeSha256,
      outputDirectory: installed.directory,
      unchanged: installed.unchanged
    };
    if (options.reportPath) {
      const reportPath = resolve(options.reportPath);
      await mkdir(dirname(reportPath), { recursive: true });
      await writeFile(reportPath, `${JSON.stringify(finalReport, null, 2)}\n`, "utf8");
    }
    return finalReport;
  } finally {
    await rm(stageRoot, { recursive: true, force: true });
  }
}
