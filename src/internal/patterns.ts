/**
 * 字体包协议与配方共用的基础正则与安全相对路径校验模式（纯逻辑，零 Node 依赖）。
 */
import { z } from "zod";

export const identifierPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
export const sha256Pattern = /^[a-f0-9]{64}$/u;
export const fontNamePattern = /^[\p{L}\p{N}\s._-]+$/u;

export const identifierSchema = z
  .string()
  .regex(identifierPattern, "标识符仅支持小写字母、数字和连字符");

export const sha256Schema = z
  .string()
  .regex(sha256Pattern, "必须是 64 位小写十六进制 SHA-256 摘要");

export const fontFamilySchema = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(fontNamePattern, "字体家族名称包含不支持的字符");

export const safeRelativePathSchema = z
  .string()
  .trim()
  .min(1)
  .max(300)
  .refine(
    (value) =>
      !value.includes("\\") &&
      !value.includes("\0") &&
      !value.startsWith("/") &&
      !value.split("/").some((segment) => segment === ".." || segment === ""),
    "资源必须使用安全的 POSIX 相对路径"
  );
