import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { unzipSync } from "fflate";
import { afterEach, describe, expect, it } from "vitest";
import {
  buildFontPackArchive,
  createDeterministicFontPackArchive,
  fontPackArchiveName
} from "../src/builder/index.js";
import { writeFontPack, hash } from "./fixtures.js";

const temporaryDirectories: string[] = [];

afterEach(async () => {
  await Promise.all(
    temporaryDirectories.splice(0).map((directory) =>
      rm(directory, { recursive: true, force: true })
    )
  );
});

describe("字体包 ZIP 发行归档", () => {
  it("使用宿主无关默认前缀并支持自定义前缀", () => {
    expect(fontPackArchiveName("serif-sc", "1.0.0")).toBe(
      "FontPack-serif-sc-1.0.0.zip"
    );
    expect(fontPackArchiveName("serif-sc", "1.0.0", "MorphDoc-FontPack")).toBe(
      "MorphDoc-FontPack-serif-sc-1.0.0.zip"
    );
  });

  it("生成可复现且可直接解压到字体包根目录的归档", async () => {
    const root = await mkdtemp(join(tmpdir(), "markdown-font-archive-"));
    temporaryDirectories.push(root);
    await mkdir(join(root, "fonts"), { recursive: true });
    await Promise.all([
      writeFile(join(root, "font-pack.json"), "{}\n", "utf8"),
      writeFile(join(root, "fonts", "Regular.ttf"), new Uint8Array([1, 2, 3]))
    ]);

    const first = await createDeterministicFontPackArchive(
      root,
      "serif-sc/1.0.0"
    );
    const second = await createDeterministicFontPackArchive(
      root,
      "serif-sc/1.0.0"
    );
    expect(first.content).toEqual(second.content);
    expect(first.entries).toEqual([
      "serif-sc/1.0.0/font-pack.json",
      "serif-sc/1.0.0/fonts/Regular.ttf"
    ]);
    const entries = unzipSync(first.content);
    expect(new TextDecoder().decode(entries[first.entries[0]!])).toBe("{}\n");
    expect(entries[first.entries[1]!]).toEqual(new Uint8Array([1, 2, 3]));
  });

  it("通过 buildFontPackArchive 验证已安装字体包并写出归档与报告", async () => {
    const base = await mkdtemp(join(tmpdir(), "markdown-font-archive-full-"));
    temporaryDirectories.push(base);
    const root = join(base, "root");
    const webBytes = new Uint8Array([0x77, 0x4f, 0x46, 0x32, 0x00]); // "wOF2\0"
    const docxBytes = new Uint8Array([0x00, 0x01, 0x00, 0x00, 0x00]);
    await writeFontPack(root, {
      id: "demo-cjk",
      version: "1.2.0",
      web: webBytes,
      docx: docxBytes
    });
    const outputDirectory = join(base, "out");
    const reportPath = join(base, "out", "archive-report.json");
    const report = await buildFontPackArchive({
      packRoot: root,
      packId: "demo-cjk",
      packVersion: "1.2.0",
      outputDirectory,
      archivePrefix: "CustomPack",
      reportPath,
      inspectFonts: async (sources) =>
        sources.map((source) => ({
          fingerprint: hash(docxBytes),
          metadata: {
            signature: "\u0000\u0001\u0000\u0000",
            family: source.family,
            subfamily: "Regular",
            weightClass: source.weight,
            permission: "installable"
          }
        }))
    });
    expect(report.artifactName).toBe("CustomPack-demo-cjk-1.2.0.zip");
    expect(report.entries).toContain("demo-cjk/1.2.0/font-pack.json");
    const diskReport = JSON.parse(await readFile(reportPath, "utf8"));
    expect(diskReport.sha256).toBe(report.sha256);
    const zipBytes = await readFile(report.artifactPath);
    expect(unzipSync(zipBytes)["demo-cjk/1.2.0/OFL.txt"]).toBeDefined();
  });

  it("拒绝归档包含符号链接的文件", async () => {
    const root = await mkdtemp(join(tmpdir(), "markdown-font-archive-sym-"));
    temporaryDirectories.push(root);
    await writeFile(join(root, "font-pack.json"), "{}\n", "utf8");
    await symlink(join(root, "font-pack.json"), join(root, "alias.json"));
    await expect(
      createDeterministicFontPackArchive(root, "serif-sc/1.0.0")
    ).rejects.toThrow("符号链接");
  });
});
