import { existsSync } from "node:fs";
import { promises as fs } from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import type { TrionicConfig } from "./types";

export async function handleFontProxyRequest(
  request: Request,
  projectRoot: string,
  config: TrionicConfig,
  mode: "development" | "production",
): Promise<Response> {
  if (!config.fonts.allowRemote) {
    return new Response("Remote fonts are disabled", { status: 403 });
  }

  const url = new URL(request.url);
  const explicitUrl = url.searchParams.get("url");
  const family = url.searchParams.get("family");
  const weights = url.searchParams.get("weights") ?? "400";
  const subsets = url.searchParams.get("subsets") ?? "latin";

  const source = explicitUrl ? decodeURIComponent(explicitUrl) : buildGoogleCssUrl(family, weights, subsets);

  if (!source) {
    return new Response("Missing font source", { status: 400 });
  }

  if (!isAllowedFontSource(source)) {
    return new Response("Blocked font URL", { status: 403 });
  }

  const cacheRoot = path.join(projectRoot, ".trionic", "cache", "fonts");
  await fs.mkdir(cacheRoot, { recursive: true });

  const key = createHash("sha1").update(source).digest("hex");
  const bodyPath = path.join(cacheRoot, `${key}.bin`);
  const metaPath = path.join(cacheRoot, `${key}.json`);

  if (existsSync(bodyPath) && existsSync(metaPath)) {
    const bytes = await fs.readFile(bodyPath);
    const meta = JSON.parse(await fs.readFile(metaPath, "utf8")) as { contentType: string };
    return new Response(bytes, {
      headers: {
        "content-type": meta.contentType,
        "cache-control": cacheControl(mode),
        "x-trionic-font-cache": "HIT",
      },
    });
  }

  const response = await fetch(source);
  if (!response.ok) {
    return new Response(`Font fetch failed: ${response.status}`, { status: 502 });
  }

  const bytes = new Uint8Array(await response.arrayBuffer());
  const contentType = response.headers.get("content-type") ?? "application/octet-stream";
  await fs.writeFile(bodyPath, bytes);
  await fs.writeFile(metaPath, JSON.stringify({ contentType }, null, 2), "utf8");

  return new Response(bytes, {
    headers: {
      "content-type": contentType,
      "cache-control": cacheControl(mode),
      "x-trionic-font-cache": "MISS",
    },
  });
}

function buildGoogleCssUrl(family: string | null, weights: string, subsets: string): string | null {
  if (!family) {
    return null;
  }

  const safeFamily = family.trim().replace(/\s+/g, "+");
  const safeWeights = weights
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)
    .join(";");
  const safeSubsets = subsets
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)
    .join(",");

  const familyQuery = safeWeights ? `family=${safeFamily}:wght@${safeWeights}` : `family=${safeFamily}`;
  return `https://fonts.googleapis.com/css2?${familyQuery}&display=swap&subset=${safeSubsets}`;
}

function isAllowedFontSource(source: string): boolean {
  try {
    const url = new URL(source);
    if (!["http:", "https:"].includes(url.protocol)) {
      return false;
    }

    const blockedHosts = new Set(["localhost", "127.0.0.1", "0.0.0.0", "::1"]);
    return !blockedHosts.has(url.hostname);
  } catch {
    return false;
  }
}

function cacheControl(mode: "development" | "production"): string {
  return mode === "production" ? "public, max-age=31536000, immutable" : "public, max-age=0, must-revalidate";
}
