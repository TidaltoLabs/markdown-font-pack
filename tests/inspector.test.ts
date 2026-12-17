import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  inspectFontSources,
  normalizeSfntWeightClass,
  readSfntFontMetadata,
  resolveFontEmbeddingPermission
} from "../src/inspector.js";

const katexFontRoot = join(
  dirname(createRequire(import.meta.url).resolve("katex/package.json")),
  "dist",
  "fonts"
);

describe("@tidaltolabs/markdown-font-pack/inspector SFNT 原生解析器", () => {
  it("应正确提取 KaTeX TTF 元数据并支持权重规范化", async () => {
    const ttf = new Uint8Array(await readFile(join(katexFontRoot, "KaTeX_Main-Regular.ttf")));
    const meta = readSfntFontMetadata(ttf);
    expect(meta.family).toContain("KaTeX");
    expect(meta.weightClass).toBe(400);
    expect(meta.permission).toBe("installable");

    const inspected = await inspectFontSources([{ source: "KaTeX_Main-Regular.ttf", weight: 700, content: ttf }]);
    expect(inspected).toHaveLength(1);
    expect(inspected[0]!.metadata.weightClass).toBe(700);
    expect(inspected[0]!.fingerprint).toMatch(/^[0-9a-f]{64}$/);
  });

  it("应拒绝无效 fsType、损坏 SFNT 魔数及超限输入", async () => {
    expect(resolveFontEmbeddingPermission(0)).toBe("installable");
    expect(resolveFontEmbeddingPermission(0x0008)).toBe("editable");
    expect(() => resolveFontEmbeddingPermission(0x0002)).toThrow("禁止嵌入");
    expect(() => resolveFontEmbeddingPermission(0x0004)).toThrow("仅允许预览和打印");
    expect(() => resolveFontEmbeddingPermission(0x0010)).toThrow("保留或位图嵌入标志");
    expect(() => resolveFontEmbeddingPermission(-1)).toThrow("fsType 无效");

    expect(() => readSfntFontMetadata(new Uint8Array([1, 2, 3]))).toThrow("大小无效");
    expect(() => readSfntFontMetadata(new Uint8Array(64))).toThrow("受支持的 TrueType");
    expect(() => normalizeSfntWeightClass(new Uint8Array(64), 0)).toThrow("1 到 1000");

    await expect(
      inspectFontSources([{ source: "tiny.ttf", weight: 400, content: new Uint8Array(8) }])
    ).rejects.toThrow("大小无效");
  });
});
