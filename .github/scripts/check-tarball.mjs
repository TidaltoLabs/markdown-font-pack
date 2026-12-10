/**
 * npm 发布包（.tgz）真实消费者冒烟验证脚本：
 * 在完全隔离的临时目录中安装本地打包的 `.tgz`，验证主入口与 `./builder` 子路径导出可用。
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const [archive] = process.argv.slice(2);
if (!archive) {
  throw new Error("请指定待验证的 npm 压缩包路径");
}

const consumer = mkdtempSync(join(tmpdir(), "markdown-font-pack-consumer-"));
try {
  writeFileSync(
    join(consumer, "package.json"),
    '{"private":true,"type":"module"}\n',
    "utf8"
  );
  execFileSync("pnpm", ["add", "--ignore-scripts", resolve(archive)], {
    cwd: consumer,
    stdio: "inherit"
  });

  execFileSync(process.execPath, ["--input-type=module", "-"], {
    cwd: consumer,
    stdio: ["pipe", "inherit", "inherit"],
    input: `
      import assert from "node:assert/strict";
      import {
        FONT_PACK_MANIFEST_VERSION,
        discoverFontPacks,
        findInstalledFontPackFace,
        fontPackManifestSchema,
        readInstalledFontPackAsset,
        resolveFontPackFaces
      } from "@tidaltolabs/markdown-font-pack";
      import {
        FONT_PACK_RECIPE_VERSION,
        buildFontPack,
        buildFontPackArchive,
        createDeterministicFontPackArchive,
        fontPackArchiveName,
        fontPackRecipeSchema,
        verifyFontPack
      } from "@tidaltolabs/markdown-font-pack/builder";

      assert.equal(FONT_PACK_MANIFEST_VERSION, 1);
      assert.equal(FONT_PACK_RECIPE_VERSION, 1);
      assert.equal(typeof fontPackManifestSchema.parse, "function");
      assert.equal(typeof fontPackRecipeSchema.parse, "function");
      assert.equal(typeof discoverFontPacks, "function");
      assert.equal(typeof findInstalledFontPackFace, "function");
      assert.equal(typeof readInstalledFontPackAsset, "function");
      assert.equal(typeof resolveFontPackFaces, "function");
      assert.equal(typeof buildFontPack, "function");
      assert.equal(typeof verifyFontPack, "function");
      assert.equal(typeof buildFontPackArchive, "function");
      assert.equal(typeof createDeterministicFontPackArchive, "function");
      assert.equal(fontPackArchiveName("demo", "1.0.0"), "FontPack-demo-1.0.0.zip");
    `
  });

  console.log("已从 npm 压缩包验证 @tidaltolabs/markdown-font-pack 全部导出入口");
} finally {
  rmSync(consumer, { recursive: true, force: true });
}
