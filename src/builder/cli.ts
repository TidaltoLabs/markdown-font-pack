#!/usr/bin/env node
/**
 * 独立字体包命令行工具（build / verify / archive）。
 */
import { resolve } from "node:path";
import { buildFontPackArchive } from "./archive.js";
import { buildFontPack, verifyFontPack } from "./builder.js";

function parseArguments(values: string[]) {
  const result = new Map<string, string>();
  for (let index = 0; index < values.length; index += 2) {
    const key = values[index];
    const value = values[index + 1];
    if (!key?.startsWith("--") || !value || value.startsWith("--")) {
      throw new Error(`无效命令参数：${key ?? ""}`);
    }
    result.set(key.slice(2), value);
  }
  return result;
}

function requiredOption(values: Map<string, string>, name: string) {
  const value = values.get(name);
  if (!value) {
    throw new Error(`缺少必需参数 --${name}`);
  }
  return value;
}

function printHelp() {
  process.stdout.write(
    [
      "用法: markdown-font-pack <build|verify|archive> [参数]",
      "",
      "子命令:",
      "  build    --recipe <path> --source-root <dir> --output-root <dir> [--report <path>]",
      "  verify   --root <dir> --pack-id <id> --pack-version <ver> [--app-version <ver>]",
      "  archive  --root <dir> --pack-id <id> --pack-version <ver> --output <dir> [--prefix <name>] [--app-version <ver>] [--report <path>]"
    ].join("\n") + "\n"
  );
}

async function main() {
  const command = process.argv[2];
  if (!command || command === "--help" || command === "-h") {
    printHelp();
    return undefined;
  }
  const values = parseArguments(process.argv.slice(3));
  if (command === "build") {
    return buildFontPack({
      recipePath: resolve(requiredOption(values, "recipe")),
      sourceRoot: resolve(requiredOption(values, "source-root")),
      outputRoot: resolve(requiredOption(values, "output-root")),
      reportPath: values.get("report") ? resolve(values.get("report")!) : undefined
    });
  }
  if (command === "verify") {
    return verifyFontPack({
      root: resolve(requiredOption(values, "root")),
      packId: requiredOption(values, "pack-id"),
      packVersion: requiredOption(values, "pack-version"),
      appVersion: values.get("app-version")
    });
  }
  if (command === "archive") {
    return buildFontPackArchive({
      packRoot: resolve(requiredOption(values, "root")),
      packId: requiredOption(values, "pack-id"),
      packVersion: requiredOption(values, "pack-version"),
      outputDirectory: resolve(requiredOption(values, "output")),
      archivePrefix: values.get("prefix"),
      appVersion: values.get("app-version"),
      reportPath: values.get("report") ? resolve(values.get("report")!) : undefined
    });
  }
  throw new Error("命令必须是 build、verify 或 archive");
}

main()
  .then((result) => {
    if (result !== undefined) {
      process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    }
  })
  .catch((error: unknown) => {
    process.stderr.write(
      `${error instanceof Error ? error.stack ?? error.message : String(error)}\n`
    );
    process.exitCode = 1;
  });
