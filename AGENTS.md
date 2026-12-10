# AGENTS.md — markdown-font-pack

## 仓库定位

- 本仓库隶属 [TidaltoLabs/markdown-kit](https://github.com/TidaltoLabs/markdown-kit) L0 基础能力层，负责导出 `@tidaltolabs/markdown-font-pack` 与 `@tidaltolabs/markdown-font-pack/builder`。
- 严禁引入任何特定宿主名称（如硬编码 MorphDoc 专用包 ID、Windows 安装器 `app-builder-lib` 等）或 DOM/浏览器运行期依赖。

## 代码与验证规范

- 所有回复、文档、提交说明与代码注释统一使用**简体中文**。
- 可信文件操作必须通过 `src/internal/fs-trust.ts`，严禁绕过 `lstat` 符号链接检查与 `realpath` 目录边界校验。
- 修改后必须执行：

```bash
pnpm run check
```
