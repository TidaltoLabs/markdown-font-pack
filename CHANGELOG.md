# Changelog

所有面向 `@tidaltolabs/markdown-font-pack` 的重要变更均记录于此。格式遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.0.0/)，版本号遵循语义化版本规范。

## [0.9.2] - 2026-12-26

### 变更
- 随 `markdown-kit v0.9.2` 全 15 仓严格锁步对齐发布（无功能行为变更）。

## [0.9.1] - 2026-12-26

### 变更
- 随 `markdown-kit v0.9.1` 全 15 仓严格锁步对齐发布（无功能行为变更）。

## [0.9.0] - 2026-12-23

### 变更
- 随 `markdown-kit v0.9.0` 全 15 仓严格锁步对齐发布（无功能行为变更）。

## [0.8.2] - 2026-12-19

### 变更
- 随 `markdown-kit v0.8.2` 全 14 仓严格锁步对齐发布。

## [0.8.1] - 2026-12-19

- 全 14 仓锁步对齐 `v0.8.1`（无功能行为变更）。

## [0.8.0] - 2026-12-19

### 变更
- 随 `markdown-kit v0.8.0` 全仓锁步升版发布，保持对外 API 与契约完全兼容。

## [Unreleased]

## [0.7.4] - 2026-12-18

- 补齐 `"sideEffects": false` 声明；
- 随 `markdown-kit` 全生态锁步统一升版至 `0.7.4`。

## [0.7.3] - 2026-12-18

- 随 `markdown-kit` 全生态锁步统一升版至 `0.7.3`。

## [0.7.2] - 2026-12-17

- 随 `markdown-kit` 全生态锁步统一升版至 `0.7.2`。

## [0.7.1] - 2026-12-17

- 随 `markdown-kit` 全生态锁步统一升版至 `0.7.1`。

## [0.7.0] - 2026-12-17

- 新增 `./inspector`（`inspectFontSources`、`readSfntFontMetadata`、`resolveFontEmbeddingPermission`、`normalizeSfntWeightClass`）并移除对 L2 `@tidaltolabs/markdown-docx` 的反向 `peerDependencies` 依赖，消除 L0→L2 拓扑反转。
- 随 `markdown-kit` 全生态锁步统一升版至 `0.7.0`。

## [0.6.0] - 2026-12-15

- 随 `markdown-kit` 全生态锁步统一升级版本号至 `0.6.0`（维持对 `@tidaltolabs/markdown-docx >=0.1.0` 的向后兼容可选 peer 声明）。

---

## [0.1.0] - 2026-12-11

### Added

- 合并拆分自 MorphDoc 的 `font-pack-registry` 与 `font-pack-builder`，建立独立、宿主无关的受校验字体包基础库；
- 暴露主入口 `@tidaltolabs/markdown-font-pack`（协议 Schema、SemVer 兼容计算、`discoverFontPacks`、`resolveFontPackFaces`、`findInstalledFontPackFace`、`readInstalledFontPackAsset`）；
- 暴露构建入口 `@tidaltolabs/markdown-font-pack/builder`（配方 Schema、`buildFontPack`、`verifyFontPack`、`buildFontPackArchive`、`createDeterministicFontPackArchive`、`fontPackArchiveName` 及 `markdown-font-pack` CLI）；
- `discoverFontPacks` 与 `verifyFontPack` 支持省略 `appVersion`，便于无头服务端直接消费；
- 抽离内部可信文件读取与 SHA-256 校验模块 `fs-trust`，统一消除重复文件系统校验逻辑。
