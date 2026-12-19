# @tidaltolabs/markdown-font-pack

[![License](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)

宿主无关的受校验离线字体包协议、安全加载注册表、SFNT `./inspector` 检查器与打包构建工具（当前锁步版本 `0.8.1`），为浏览器渲染（WOFF2 `@font-face`）与 Word DOCX 嵌入（静态 TrueType）提供单一字体包契约与 SHA-256 完整性防线。

## 核心特性

- **清晰的双子路径分层**：
  - **`@tidaltolabs/markdown-font-pack`**：轻量运行时协议与注册表（仅依赖 `zod`），提供 `font-pack.json` Schema 校验、多根目录优先级发现、SemVer 兼容判定、`family/aliases + weight + style` 精确字面匹配与按 ID 检索；
  - **`@tidaltolabs/markdown-font-pack/builder`**：基于 `recipe.json` 构建、校验并打包确定性 ZIP 字体包的工程工具链（`buildFontPack`、`verifyFontPack`、`buildFontPackArchive`、`createDeterministicFontPackArchive` 与 CLI `markdown-font-pack`）。
- **纵深安全防线**：
  - 全链路采用 `lstat` + `realpath` 严格拒绝任何符号链接与 `..` 目录穿越；
  - 对字体清单、许可证、WOFF2 与 TrueType 资产强制校验体积阈值（上限总计 `96 MiB`）、格式幻数及每次读取的实时 SHA-256。
- **可选 SFNT 元数据检视**：构建器支持注入自定义 `FontMetadataInspector`，未指定时可自动关联可选同级包 `@tidaltolabs/markdown-docx/engine`。

## 安装

```bash
pnpm add @tidaltolabs/markdown-font-pack
# 如需在构建脚本中直接检验 TTF/WOFF2 SFNT 表结构，可附带可选 peer 依赖：
pnpm add @tidaltolabs/markdown-docx
```

## 快速上手

```ts
import {
  discoverFontPacks,
  findInstalledFontPackFace,
  readInstalledFontPackAsset,
  resolveFontPackFaces
} from "@tidaltolabs/markdown-font-pack";

// 1. 从多根目录按优先级发现字体包（appVersion 可选）
const registry = await discoverFontPacks({
  roots: ["/opt/font-packs"],
  appVersion: "0.8.1"
});

// 2. 解析所需字族与字重/字型
const resolution = resolveFontPackFaces(
  [{ family: "MorphDoc Serif SC", weight: 400, style: "normal" }],
  registry.packs
);

for (const match of resolution.resolved) {
  const woff2 = await readInstalledFontPackAsset(match.face.web);
  console.log(match.pack.id, match.face.id, woff2.byteLength);
}

// 3. 精确按 ID 检索（适合静态路由与 DOCX 嵌入器）
const hit = findInstalledFontPackFace(registry.packs, "morphdoc-serif-sc", "1.0.0", "serif-regular");
```

### 构建与打包 CLI

```bash
markdown-font-pack build --recipe ./recipe.json --source-root ./assets --output-root ./dist/font-packs
markdown-font-pack verify --root ./dist/font-packs --pack-id my-pack --pack-version 1.0.0
markdown-font-pack archive --root ./dist/font-packs --pack-id my-pack --pack-version 1.0.0 --output ./release
```

## 文档导航

- [完整 API、常量阈值与构建器参考](docs/api-reference.md)
- [跨仓对接与集成指南](docs/integration.md)

## 本地验证

```bash
pnpm install
pnpm run verify
```

## 开源协议

[Apache-2.0](LICENSE)
