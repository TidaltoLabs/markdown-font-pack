/**
 * 字体包注册表、诊断与字面解析的公共类型定义。
 */
import type { FontPackAsset, FontPackFace, FontPackManifest } from "./schema.js";

export type FontPackDiagnosticSeverity = "info" | "warning" | "error";

export type FontPackDiagnosticCode =
  | "ROOT_NOT_FOUND"
  | "ROOT_INVALID"
  | "PACK_LIMIT_EXCEEDED"
  | "PACK_LAYOUT_INVALID"
  | "MANIFEST_INVALID"
  | "PACK_INCOMPATIBLE"
  | "PACK_SHADOWED"
  | "RESOURCE_INVALID"
  | "FONT_FACE_NOT_PROVIDED";

export interface FontPackDiagnostic {
  code: FontPackDiagnosticCode;
  severity: FontPackDiagnosticSeverity;
  message: string;
  root?: string | undefined;
  packId?: string | undefined;
  packVersion?: string | undefined;
  faceId?: string | undefined;
}

export type InstalledFontPackAsset = FontPackAsset & {
  absolutePath: string;
  packDirectory: string;
};

export interface InstalledFontPackFace
  extends Omit<FontPackFace, "web" | "docx"> {
  web: InstalledFontPackAsset & { format: "woff2" };
  docx: InstalledFontPackAsset & { format: "truetype" };
}

export interface InstalledFontPack
  extends Omit<FontPackManifest, "faces"> {
  root: string;
  directory: string;
  rootIndex: number;
  fingerprint: string;
  faces: InstalledFontPackFace[];
}

export interface FontPackRegistryResult {
  packs: InstalledFontPack[];
  diagnostics: FontPackDiagnostic[];
  fingerprint: string;
}

export interface FontPackFaceRequest {
  family: string;
  aliases?: readonly string[] | undefined;
  weight: number;
  style: "normal" | "italic";
}

export interface ResolvedFontPackFace {
  request: FontPackFaceRequest;
  pack: InstalledFontPack;
  face: InstalledFontPackFace;
  matchedFamily: string;
}

export interface FontPackFaceResolution {
  resolved: ResolvedFontPackFace[];
  unmatched: FontPackFaceRequest[];
  diagnostics: FontPackDiagnostic[];
}

export interface DiscoverFontPacksOptions {
  /** 待扫描的字体包根目录列表（按顺序优先选择靠前根目录中的字体包） */
  roots: readonly string[];
  /**
   * 可选的宿主应用版本号（SemVer）；
   * 传入时严格校对字体包 `compatibility` 版本区间，省略时跳过应用版本兼容过滤（适用于无头服务）。
   */
  appVersion?: string | undefined;
}

export interface ResolveFontPackFacesOptions {
  preferredPackIds?: readonly string[] | undefined;
  reportMissing?: boolean | undefined;
}
