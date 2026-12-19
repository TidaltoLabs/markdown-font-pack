# markdown-font-pack 完整 API 与参数参考

本文档列出 `@tidaltolabs/markdown-font-pack@0.8.1` 运行时主入口、`./inspector`（SFNT 元数据检查器）及 `./builder` 子路径的全部 Schema、常量阈值、函数与类型定义。

---

## 1. 安全阈值与协议常量 (`schema.ts`)

| 常量名 | 精确值 | 说明 |
|---|---|---|
| `FONT_PACK_MANIFEST_VERSION` | `1` | `font-pack.json` 清单协议版本 |
| `FONT_PACK_RECIPE_VERSION` | `1` | 构建配方 `recipe.json` 协议版本（`/builder`） |
| `MAXIMUM_FONT_PACK_COUNT` | `8` | 单个注册表扫描周期最多容纳字体包数 |
| `MAXIMUM_FONT_PACK_FACE_COUNT` | `16` | 单字体包内最大字面数 |
| `MAXIMUM_FONT_PACK_MANIFEST_BYTES` | `128 * 1024` (128 KiB) | 清单 JSON 最大文件字节 |
| `MAXIMUM_FONT_PACK_LICENSE_BYTES` | `256 * 1024` (256 KiB) | LICENSE 文件最大字节 |
| `MAXIMUM_FONT_PACK_WEB_FONT_BYTES` | `8 * 1024 * 1024` (8 MiB) | 单个 WOFF2 网页字体最大字节 |
| `MAXIMUM_FONT_PACK_DOCX_FONT_BYTES` | `16 * 1024 * 1024` (16 MiB) | 单个 TrueType DOCX 字体最大字节 |
| `MAXIMUM_FONT_PACK_TOTAL_BYTES` | `96 * 1024 * 1024` (96 MiB) | 单字体包总资产大小上限 |

---

## 2. 运行时注册与字面解析 (`registry.ts`, `resolver.ts`, `schema.ts`)

| 函数名 | 精确签名 | 说明 |
|---|---|---|
| `discoverFontPacks` | `(options: DiscoverFontPacksOptions) => Promise<FontPackRegistryResult>` | 扫描 `roots`（按顺序优先选择靠前根目录）；可选 `appVersion` 进行 SemVer 区间过滤；返回 `packs`, `diagnostics`, `fingerprint` |
| `readInstalledFontPackAsset` | `(asset: InstalledFontPackAsset) => Promise<Uint8Array>` | 经 `realpath` + SHA-256 校验安全读取资产二进制 |
| `resolveFontPackFaces` | `(requests: readonly FontPackFaceRequest[], packs: readonly InstalledFontPack[], options?: ResolveFontPackFacesOptions) => FontPackFaceResolution` | 按 `family`/`aliases` + `weight` + `style` 批量解析字面（支持 `preferredPackIds` 排序加权） |
| `findInstalledFontPackFace` | `(packs, packId, packVersion, faceId) => { pack, face } \| undefined` | 按确切包 ID、版本和字面 ID 精确查找（未命中返回 `undefined`） |
| `parseSemanticVersion` / `compareSemanticVersions` / `isAppVersionCompatible` | SemVer 2.0 解析、比较与范围判定函数 | — |
| Zod Schemas | `fontPackManifestSchema`, `fontPackFaceSchema`, `semanticVersionSchema` | 对应推导类型 `FontPackManifest`, `FontPackFace`, `FontPackAsset` |

---

## 3. 构建器与离线 ZIP 打包 (`@tidaltolabs/markdown-font-pack/builder`)

| 导出符号 | 精确签名 | 说明 |
|---|---|---|
| `buildFontPack` | `(options: BuildFontPackOptions) => Promise<FontPackBuildReport>` | 从 `recipePath` 与 `sourceRoot` 校验 SFNT、计算 SHA-256 并写入标准化字体包目录 |
| `verifyFontPack` | `(options: VerifyFontPackOptions) => Promise<FontPackBuildReport>` | 全量验证已生成字体包的清单完整性、文件哈希与兼容性元数据 |
| `buildFontPackArchive` | `(options: BuildFontPackArchiveOptions) => Promise<FontPackArchiveReport>` | 打包为确定性 ZIP 归档（固定 mtime 与规范文件顺序保证跨机器哈希可复现） |
| `createDeterministicFontPackArchive` | `(packDirectory: string, prefix: string) => Promise<{ content: Uint8Array; entries: string[] }>` | 低阶确定性 ZIP 打包工具 |
| `fontPackArchiveName` | `(packId, packVersion, prefix?) => string` | 生成标准化压缩包文件名 |
| `fontPackRecipeSchema` | Zod Schema (`FontPackRecipe`) | 构建配方校验证书 |

---

## 4. 诊断错误码 (`FontPackDiagnosticCode`)

`ROOT_NOT_FOUND`、`ROOT_INVALID`、`PACK_LIMIT_EXCEEDED`、`PACK_LAYOUT_INVALID`、`MANIFEST_INVALID`、`PACK_INCOMPATIBLE`、`PACK_SHADOWED`、`RESOURCE_INVALID`、`FONT_FACE_NOT_PROVIDED`。
