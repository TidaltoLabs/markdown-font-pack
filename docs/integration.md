# markdown-font-pack 跨仓对接与集成指南

`@tidaltolabs/markdown-font-pack` 为 Web 排版引擎（`paging-engine` / `paging-pdf`）与 Word 导出引擎（`@tidaltolabs/markdown-docx`）共享离线可审计字库提供统一契约。

---

## 1. 上下游生态图

```mermaid
flowchart LR
    Recipe["字体构建配方 recipe.json + WOFF2/TTF 源"] -- "builder CLI / buildFontPack" --> Pack["离线字体包目录 / .zip"]
    Pack -- "discoverFontPacks / readInstalledFontPackAsset" --> Reg["@tidaltolabs/markdown-font-pack"]
    Reg -- "web (WOFF2)" --> Web["Browser @font-face / paging-pdf HTTP 服务"]
    Reg -- "docx (TrueType)" --> Docx["@tidaltolabs/markdown-docx (内嵌静态字体)"]
```

---

## 2. 跨仓集成要点

1. **Web 预览 / PDF 服务端字体路由接入**：
   - 使用 `discoverFontPacks({ roots })` 启动加载并缓存 `packs`；
   - 收到 `/font-packs/:packId/:packVersion/:faceId` 静态请求时，调用 `findInstalledFontPackFace` + `readInstalledFontPackAsset(face.web)` 验证路径与实时 SHA-256 后安全吐出 `font/woff2`。
2. **DOCX 字体嵌入式构建校验（与 `@tidaltolabs/markdown-docx`）**：
   - 运行 `markdown-font-pack build` 或 `verifyFontPack` 时，若项目同装了 `@tidaltolabs/markdown-docx`，构建器自动通过可选入口解析 `@tidaltolabs/markdown-docx/engine` 的 `prepareDocxFonts` 校验 TrueType 字体权限与 SFNT `OS/2`、`name`、`post` 关键表完整性，拒绝打包带禁嵌位或残缺字表的字体。
3. **跨桌面应用版本兼容性控制**：
   - 桌面宿主（如 Electron / Tauri）传入自身 `appVersion`，可确保下载的高版本字体包只在支持新引擎特性的宿主中激活，防止旧版客户端崩溃。
