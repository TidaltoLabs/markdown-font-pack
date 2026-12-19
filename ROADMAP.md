# Roadmap

本文件记录 `@tidaltolabs/markdown-font-pack` 的架构定位、演进节奏与后续规划。

## 版本规划

- **M01 (`0.1.z`) — 协议独立与生态统一（已完成）**
  - 从 `MorphDoc` 拆出 `font-pack-registry` 与 `font-pack-builder` 通用能力，建立宿主无关单一协议真源。
  - 支撑 `morphdoc-server` 与 `MorphDoc` 共同消费同一套 WOFF2 + TrueType 字体包加载与 SHA-256 校验体系。
- **M02 (`0.6.0`–`0.8.1`) — `./inspector` SFNT 检查器落地与全仓锁步（已发布）**
  - 已独立导出 `./inspector` 子路径（零宿主耦合 SFNT 元数据与字重检查器）。
  - 随 `markdown-kit` 全 14 仓严格锁步发布至 **`0.8.1`**。
- **M03 (`0.3.z+`) — 分布式字体包清单（规划中）**
  - 支持多架构/多格式容器构建索引生成与缓存签名验证。
