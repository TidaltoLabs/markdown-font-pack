/**
 * 受信任目录与文件安全读取工具：
 * 统一阻断符号链接、`..` 路径穿越、字节长度超限与 SHA-256 篡改，消除注册表与构建器的重复校验逻辑。
 */
import { createHash } from "node:crypto";
import { lstat, readFile, realpath, stat } from "node:fs/promises";
import { isAbsolute, relative, resolve, sep } from "node:path";

/** 计算字节数组或 UTF-8 字符串的小写十六进制 SHA-256 摘要 */
export function sha256Hex(content: Uint8Array | string): string {
  return createHash("sha256").update(content).digest("hex");
}

/** 将 Windows 风格分隔符归一化为 POSIX 风格 */
export function normalizePosixSegments(relativePath: string): string[] {
  return relativePath.split(/[\\/]/u);
}

/** 判断目标路径是否严格位于根目录内部（不允许等于根目录或越出根目录） */
export function isContainedPath(root: string, target: string): boolean {
  const rel = relative(root, target);
  return rel !== ".." && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
}

/** 校验并解析一个非符号链接的受信任普通目录 */
export async function resolveTrustedDirectory(root: string): Promise<string> {
  const requested = resolve(root);
  const status = await lstat(requested);
  if (status.isSymbolicLink() || !status.isDirectory()) {
    throw new Error(`目录不是受信任的普通目录：${requested}`);
  }
  const resolved = await realpath(requested);
  const resolvedStatus = await lstat(resolved);
  if (resolvedStatus.isSymbolicLink() || !resolvedStatus.isDirectory()) {
    throw new Error(`目录真实路径不是普通目录：${resolved}`);
  }
  return resolved;
}

export interface ReadTrustedFileOptions {
  /** 期望精确字节大小（与 maximumBytes 二选一或同时生效） */
  expectedBytes?: number | undefined;
  /** 最大允许字节数 */
  maximumBytes?: number | undefined;
  /** 期望小写 SHA-256 摘要 */
  expectedSha256?: string | undefined;
}

/** 安全读取受信任根目录内的普通文件，并校验大小与 SHA-256 */
export async function readTrustedFile(
  rootDirectory: string,
  relativePath: string,
  options: ReadTrustedFileOptions = {}
): Promise<{ absolutePath: string; content: Uint8Array }> {
  const candidate = resolve(rootDirectory, ...normalizePosixSegments(relativePath));
  if (!isContainedPath(rootDirectory, candidate)) {
    throw new Error(`资源越过受信任目录：${relativePath}`);
  }
  const linkStatus = await lstat(candidate);
  if (linkStatus.isSymbolicLink() || !linkStatus.isFile()) {
    throw new Error(`资源不是普通文件：${relativePath}`);
  }
  const realCandidate = await realpath(candidate);
  if (!isContainedPath(rootDirectory, realCandidate)) {
    throw new Error(`资源真实路径越过受信任目录：${relativePath}`);
  }
  const fileStatus = await stat(realCandidate);
  if (options.expectedBytes !== undefined && fileStatus.size !== options.expectedBytes) {
    throw new Error(`资源大小不匹配：${relativePath}`);
  }
  if (options.maximumBytes !== undefined && fileStatus.size > options.maximumBytes) {
    throw new Error(`资源超过容量限制：${relativePath}`);
  }
  const content = new Uint8Array(await readFile(realCandidate));
  if (
    options.expectedSha256 !== undefined &&
    sha256Hex(content) !== options.expectedSha256.toLowerCase()
  ) {
    throw new Error(`资源 SHA-256 不匹配：${relativePath}`);
  }
  return { absolutePath: realCandidate, content };
}
