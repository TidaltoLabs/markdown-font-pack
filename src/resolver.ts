/**
 * 字体面匹配解析与按 ID 精确检索。
 */
import type {
  FontPackDiagnostic,
  FontPackFaceRequest,
  FontPackFaceResolution,
  InstalledFontPack,
  InstalledFontPackFace,
  ResolveFontPackFacesOptions
} from "./types.js";

function normalizeFontFamily(value: string) {
  return value.trim().toLocaleLowerCase("en-US");
}

function orderedPacks(
  packs: readonly InstalledFontPack[],
  preferredPackIds: readonly string[]
) {
  const preference = new Map(
    preferredPackIds.map((id, index) => [id, index])
  );
  return [...packs].sort((left, right) => {
    const leftRank = preference.get(left.id) ?? Number.MAX_SAFE_INTEGER;
    const rightRank = preference.get(right.id) ?? Number.MAX_SAFE_INTEGER;
    return leftRank !== rightRank
      ? leftRank - rightRank
      : left.id.localeCompare(right.id, "en");
  });
}

/** 按请求家族、别名、字重和样式精确匹配已安装的字体包字体面 */
export function resolveFontPackFaces(
  requests: readonly FontPackFaceRequest[],
  packs: readonly InstalledFontPack[],
  options: ResolveFontPackFacesOptions = {}
): FontPackFaceResolution {
  const resolved: FontPackFaceResolution["resolved"] = [];
  const unmatched: FontPackFaceRequest[] = [];
  const diagnostics: FontPackDiagnostic[] = [];
  const candidates = orderedPacks(packs, options.preferredPackIds ?? []);
  for (const request of requests) {
    const requestNames = new Set(
      [request.family, ...(request.aliases ?? [])].map(normalizeFontFamily)
    );
    let match: FontPackFaceResolution["resolved"][number] | undefined;
    for (const pack of candidates) {
      const face = pack.faces.find(
        (candidate) =>
          candidate.weight === request.weight &&
          candidate.style === request.style &&
          candidate.targets.some((target) =>
            requestNames.has(normalizeFontFamily(target))
          )
      );
      if (face) {
        match = {
          request,
          pack,
          face,
          matchedFamily:
            face.targets.find((target) =>
              requestNames.has(normalizeFontFamily(target))
            ) ?? request.family
        };
        break;
      }
    }
    if (match) {
      resolved.push(match);
      continue;
    }
    unmatched.push(request);
    if (options.reportMissing) {
      diagnostics.push({
        code: "FONT_FACE_NOT_PROVIDED",
        severity: "info",
        message: `没有字体包提供 ${request.family} ${request.weight} ${request.style}`
      });
    }
  }
  return { resolved, unmatched, diagnostics };
}

/** 按 packId / packVersion / faceId 精确查找已安装字体面（适合 HTTP 静态路由定位） */
export function findInstalledFontPackFace(
  packs: readonly InstalledFontPack[],
  packId: string,
  packVersion: string,
  faceId: string
): { pack: InstalledFontPack; face: InstalledFontPackFace } | undefined {
  const pack = packs.find(
    (item) => item.id === packId && item.version === packVersion
  );
  if (!pack) {
    return undefined;
  }
  const face = pack.faces.find((item) => item.id === faceId);
  return face ? { pack, face } : undefined;
}
