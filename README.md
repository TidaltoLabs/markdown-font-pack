# @tidaltolabs/markdown-font-pack

宿主无关的受校验离线字体包协议、安全加载注册表与打包构建工具，为浏览器渲染（WOFF2 `@font-face`）与 Word DOCX 嵌入（静态 TrueType）提供单一字体包契约与 SHA-256 完整性防线。

## 特性

- **双子路径清晰分层**：
  - `@tidaltolabs/markdown-font-pack`：极轻运行时协议与注册表（仅依赖 `zod`），提供 `font-pack.json` Schema 校验、多根目录优先级发现、SemVer 兼容判定、`family/aliases + weight + style` 匹配与按 ID 精确检索；
  - `@tidaltolabs/markdown-font-pack/builder`：基于 `recipe.json` 构建、验证与打包确定性 ZIP 字体包的工具链（`buildFontPack`、`verifyFontPack`、`buildFontPackArchive`、`createDeterministicFontPackArchive` 及 CLI `markdown-font-pack`）。
- **默认安全防线**：
  - 全链路使用 `lstat` + `realpath` 拒绝任何符号链接与 `..` 目录穿越；
  - 对字体包清单、许可文本、WOFF2 与 TrueType 资产强制执行字节大小上限、格式幻数与每次读取实时 SHA-256 校验，防止运行期篡改。
- **零宿主耦合**：
  - `discoverFontPacks` / `verifyFontPack` 的 `appVersion` 为可选参数，既支持桌面端应用版本兼容区间门禁，也支持无头服务等非特定宿主跳过应用版本过滤；
  - 构建器支持注入自定义 `FontMetadataInspector` 校验钩子，未指定时自动按需解析可选同级依赖 `@tidaltolabs/markdown-docx/engine`。

## 安装

```bash
pnpm add @tidaltolabs/markdown-font-pack
# 如需在构建脚本中解析 TrueType / WOFF2 SFNT 元数据，可一并安装可选 peer 依赖：
pnpm add @tidaltolabs/markdown-docx
```

## 快速上手

### 1. 运行时发现与匹配字体

```ts
import {
  discoverFontPacks,
  findInstalledFontPackFace,
  readInstalledFontPackAsset,
  resolveFontPackFaces
} from "@tidaltolabs/markdown-font-pack";

const registry = await discoverFontPacks({
  roots: ["/opt/font-packs"],
  // 省略 appVersion 则不做宿主版本兼容限制
  appVersion: "0.8.0"
});

const resolution = resolveFontPackFaces(
  [{ family: "MorphDoc Serif SC", weight: 400, style: "normal" }],
  registry.packs
);

for (const match of resolution.resolved) {
  const woff2 = await readInstalledFontPackAsset(match.face.web);
  console.log(match.pack.id, match.face.id, woff2.byteLength);
}

// 按 packId / packVersion / faceId 直接定位（适合 HTTP 静态路由）
const hit = findInstalledFontPackFace(registry.packs, "morphdoc-serif-sc", "1.0.0", "serif-regular");
```

### 2. 从配方构建并打包字体包

```ts
import {
  buildFontPack,
  buildFontPackArchive,
  verifyFontPack
} from "@tidaltolabs/markdown-font-pack/builder";

const buildReport = await buildFontPack({
  recipePath: "./recipes/my-pack/recipe.json",
  sourceRoot: "./assets/my-pack/1.0.0",
  outputRoot: "./dist/font-packs"
});

await verifyFontPack({
  root: "./dist/font-packs",
  packId: buildReport.packId,
  packVersion: buildReport.packVersion
});

const archiveReport = await buildFontPackArchive({
  packRoot: "./dist/font-packs",
  packId: buildReport.packId,
  packVersion: buildReport.packVersion,
  outputDirectory: "./dist/release",
  archivePrefix: "FontPack"
});
```

### 3. CLI 用法

```bash
markdown-font-pack build --recipe ./recipe.json --source-root ./assets --output-root ./root
markdown-font-pack verify --root ./root --pack-id my-pack --pack-version 1.0.0
markdown-font-pack archive --root ./root --pack-id my-pack --pack-version 1.0.0 --output ./release
```

## 许可

Apache-2.0
