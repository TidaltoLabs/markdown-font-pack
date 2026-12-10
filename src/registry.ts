/**
 * 受校验字体包发现与安全资产读取：
 * 扫描多根目录下的 `<packId>/<version>/font-pack.json`，校对结构、许可、WOFF2/TTF 字节长度与 SHA-256。
 */
import { lstat, readFile, readdir, realpath } from "node:fs/promises";
import { resolve } from "node:path";
import { isContainedPath, readTrustedFile, sha256Hex } from "./internal/fs-trust.js";
import {
  MAXIMUM_FONT_PACK_COUNT,
  MAXIMUM_FONT_PACK_LICENSE_BYTES,
  MAXIMUM_FONT_PACK_MANIFEST_BYTES,
  compareSemanticVersions,
  fontPackManifestSchema,
  isAppVersionCompatible,
  semanticVersionSchema
} from "./schema.js";
import type {
  DiscoverFontPacksOptions,
  FontPackDiagnostic,
  FontPackRegistryResult,
  InstalledFontPack,
  InstalledFontPackAsset,
  InstalledFontPackFace
} from "./types.js";

async function loadPack(
  root: string,
  rootIndex: number,
  idDirectory: string,
  versionDirectory: string,
  appVersion?: string
): Promise<InstalledFontPack> {
  const packDirectory = await realpath(versionDirectory);
  if (!isContainedPath(root, packDirectory)) {
    throw new Error("字体包目录越过注册根目录");
  }
  const manifestPath = resolve(packDirectory, "font-pack.json");
  const manifestStatus = await lstat(manifestPath);
  if (
    manifestStatus.isSymbolicLink() ||
    !manifestStatus.isFile() ||
    manifestStatus.size > MAXIMUM_FONT_PACK_MANIFEST_BYTES
  ) {
    throw new Error("font-pack.json 不是受支持的普通文件");
  }
  const manifest = fontPackManifestSchema.parse(
    JSON.parse(await readFile(manifestPath, "utf8")) as unknown
  );
  if (manifest.id !== idDirectory) {
    throw new Error(`清单 ID 与目录不一致：${manifest.id} != ${idDirectory}`);
  }
  const versionName = versionDirectory.split(/[\\/]/u).at(-1);
  if (manifest.version !== versionName) {
    throw new Error(`清单版本与目录不一致：${manifest.version} != ${versionName}`);
  }
  if (appVersion !== undefined && !isAppVersionCompatible(appVersion, manifest.compatibility)) {
    throw Object.assign(new Error("字体包与当前应用版本不兼容"), {
      code: "PACK_INCOMPATIBLE"
    });
  }
  const license = await readTrustedFile(packDirectory, manifest.licenseFile, {
    expectedBytes: manifest.licenseBytes,
    maximumBytes: MAXIMUM_FONT_PACK_LICENSE_BYTES,
    expectedSha256: manifest.licenseSha256
  });
  if (license.content.byteLength > MAXIMUM_FONT_PACK_LICENSE_BYTES) {
    throw new Error("字体包许可文件超过大小限制");
  }
  const faces: InstalledFontPackFace[] = [];
  for (const face of manifest.faces) {
    const web = await readTrustedFile(packDirectory, face.web.path, {
      expectedBytes: face.web.bytes,
      expectedSha256: face.web.sha256
    });
    const docx = await readTrustedFile(packDirectory, face.docx.path, {
      expectedBytes: face.docx.bytes,
      expectedSha256: face.docx.sha256
    });
    faces.push({
      ...face,
      web: {
        ...face.web,
        absolutePath: web.absolutePath,
        packDirectory
      },
      docx: {
        ...face.docx,
        absolutePath: docx.absolutePath,
        packDirectory
      }
    });
  }
  const fingerprint = sha256Hex(
    JSON.stringify({
      manifestVersion: manifest.manifestVersion,
      id: manifest.id,
      version: manifest.version,
      licenseSha256: manifest.licenseSha256,
      faces: manifest.faces.map((face) => ({
        id: face.id,
        targets: [...face.targets].sort(),
        weight: face.weight,
        style: face.style,
        web: face.web.sha256,
        docx: face.docx.sha256
      }))
    })
  );
  return {
    ...manifest,
    root,
    directory: packDirectory,
    rootIndex,
    fingerprint,
    faces
  };
}

function diagnostic(
  code: FontPackDiagnostic["code"],
  severity: FontPackDiagnostic["severity"],
  message: string,
  fields: Partial<Omit<FontPackDiagnostic, "code" | "severity" | "message">> = {}
): FontPackDiagnostic {
  return { code, severity, message, ...fields };
}

/** 扫描并验证所有配置根目录下的字体包，返回生效列表、诊断事件与注册表整体指纹 */
export async function discoverFontPacks(
  options: DiscoverFontPacksOptions
): Promise<FontPackRegistryResult> {
  if (options.appVersion !== undefined) {
    semanticVersionSchema.parse(options.appVersion);
  }
  const diagnostics: FontPackDiagnostic[] = [];
  const candidates: InstalledFontPack[] = [];
  for (const [rootIndex, configuredRoot] of options.roots.entries()) {
    let root: string;
    const requestedRoot = resolve(configuredRoot);
    try {
      const requestedStatus = await lstat(requestedRoot);
      if (requestedStatus.isSymbolicLink() || !requestedStatus.isDirectory()) {
        diagnostics.push(
          diagnostic("ROOT_INVALID", "error", "字体包根目录不是普通目录", {
            root: requestedRoot
          })
        );
        continue;
      }
      root = await realpath(requestedRoot);
    } catch {
      diagnostics.push(
        diagnostic("ROOT_NOT_FOUND", "info", "字体包根目录不存在", {
          root: requestedRoot
        })
      );
      continue;
    }
    const rootStatus = await lstat(root);
    if (rootStatus.isSymbolicLink() || !rootStatus.isDirectory()) {
      diagnostics.push(
        diagnostic("ROOT_INVALID", "error", "字体包根目录不是普通目录", { root })
      );
      continue;
    }
    const idEntries = (await readdir(root, { withFileTypes: true })).sort((a, b) =>
      a.name.localeCompare(b.name, "en")
    );
    for (const idEntry of idEntries) {
      if (!idEntry.isDirectory() || idEntry.isSymbolicLink()) {
        continue;
      }
      const idDirectory = resolve(root, idEntry.name);
      const versionEntries = (await readdir(idDirectory, { withFileTypes: true })).sort(
        (a, b) => a.name.localeCompare(b.name, "en")
      );
      for (const versionEntry of versionEntries) {
        if (
          !versionEntry.isDirectory() ||
          versionEntry.isSymbolicLink() ||
          !semanticVersionSchema.safeParse(versionEntry.name).success
        ) {
          continue;
        }
        try {
          candidates.push(
            await loadPack(
              root,
              rootIndex,
              idEntry.name,
              resolve(idDirectory, versionEntry.name),
              options.appVersion
            )
          );
        } catch (error) {
          const incompatible =
            error instanceof Error &&
            "code" in error &&
            error.code === "PACK_INCOMPATIBLE";
          diagnostics.push(
            diagnostic(
              incompatible ? "PACK_INCOMPATIBLE" : "MANIFEST_INVALID",
              incompatible ? "warning" : "error",
              error instanceof Error ? error.message : "字体包加载失败",
              {
                root,
                packId: idEntry.name,
                packVersion: versionEntry.name
              }
            )
          );
        }
      }
    }
  }
  const selected = new Map<string, InstalledFontPack>();
  for (const candidate of candidates.sort((left, right) => {
    if (left.rootIndex !== right.rootIndex) {
      return left.rootIndex - right.rootIndex;
    }
    const idOrder = left.id.localeCompare(right.id, "en");
    return idOrder !== 0
      ? idOrder
      : compareSemanticVersions(right.version, left.version);
  })) {
    const existing = selected.get(candidate.id);
    if (!existing) {
      selected.set(candidate.id, candidate);
      continue;
    }
    diagnostics.push(
      diagnostic("PACK_SHADOWED", "info", "字体包版本被更高优先级版本覆盖", {
        root: candidate.root,
        packId: candidate.id,
        packVersion: candidate.version
      })
    );
  }
  const packs = [...selected.values()];
  if (packs.length > MAXIMUM_FONT_PACK_COUNT) {
    diagnostics.push(
      diagnostic("PACK_LIMIT_EXCEEDED", "error", "可用字体包数量超过限制")
    );
    packs.length = MAXIMUM_FONT_PACK_COUNT;
  }
  return {
    packs,
    diagnostics,
    fingerprint: sha256Hex(
      packs.map((pack) => `${pack.id}@${pack.version}:${pack.fingerprint}`).join("\n")
    )
  };
}

/** 重新校验目录安全与 SHA-256 后读取已安装字体包资产字节 */
export async function readInstalledFontPackAsset(
  asset: InstalledFontPackAsset
): Promise<Uint8Array> {
  const { content } = await readTrustedFile(asset.packDirectory, asset.path, {
    expectedBytes: asset.bytes,
    expectedSha256: asset.sha256
  });
  return content;
}
