import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { promises as fs } from "node:fs";
import path from "node:path";
import { contentTypeFor } from "./static";
import type { TrionicConfig, TrionicImageFormat } from "./types";

const DEFAULT_WIDTH = 640;
const MIN_WIDTH = 16;
const MAX_WIDTH = 8192;
const MIN_QUALITY = 1;
const MAX_QUALITY = 100;

type PreferredImageFormat = Exclude<TrionicImageFormat, "original"> | "original";

interface LoadedImageSource {
  bytes: Uint8Array;
  contentType: string;
}

interface OptimizedImageResult {
  bytes: Uint8Array;
  contentType: string;
  engine: "sharp" | "passthrough";
}

interface SharpPipeline {
  rotate(): SharpPipeline;
  resize(options: { width?: number; withoutEnlargement?: boolean }): SharpPipeline;
  avif(options: { quality: number }): SharpPipeline;
  webp(options: { quality: number }): SharpPipeline;
  jpeg(options: { quality: number; mozjpeg?: boolean }): SharpPipeline;
  png(options: { quality: number; compressionLevel: number }): SharpPipeline;
  toBuffer(options?: { resolveWithObject?: boolean }): Promise<Uint8Array | SharpBufferResult>;
}

type SharpFactory = (input: Uint8Array | Buffer, options?: Record<string, unknown>) => SharpPipeline;

interface SharpBufferResult {
  data: Uint8Array;
  info?: {
    format?: string;
  };
}

export async function handleImageOptimizerRequest(
  request: Request,
  projectRoot: string,
  config: TrionicConfig,
  mode: "development" | "production",
): Promise<Response> {
  const { searchParams } = new URL(request.url);
  const sourceParam = searchParams.get("url");

  if (!sourceParam) {
    return new Response("Missing image url", { status: 400 });
  }

  const source = safeDecodeURIComponent(sourceParam);
  if (!isAllowedImageSource(source, config.images.domains)) {
    return new Response("Image source blocked by trionic.config.ts", { status: 403 });
  }

  const width = clampInteger(searchParams.get("w"), config.images.deviceSizes[0] ?? DEFAULT_WIDTH, MIN_WIDTH, MAX_WIDTH);
  const quality = clampInteger(searchParams.get("q"), config.images.quality, MIN_QUALITY, MAX_QUALITY);
  const preferredFormat = selectPreferredFormat(request.headers.get("accept"), config.images.formats);
  const sourceHint = await resolveSourceCacheHint(source, projectRoot);

  const cacheRoot = path.join(projectRoot, ".trionic", "cache", "images");
  await fs.mkdir(cacheRoot, { recursive: true });

  const cacheKey = createHash("sha1")
    .update(JSON.stringify({
      source,
      width,
      quality,
      preferredFormat,
      sourceHint,
    }))
    .digest("hex");

  const payloadPath = path.join(cacheRoot, `${cacheKey}.bin`);
  const metaPath = path.join(cacheRoot, `${cacheKey}.meta.json`);

  if (existsSync(payloadPath) && existsSync(metaPath)) {
    const cached = await fs.readFile(payloadPath);
    const metadata = JSON.parse(await fs.readFile(metaPath, "utf8")) as {
      contentType: string;
      engine?: "sharp" | "passthrough";
    };

    return new Response(cached, {
      status: 200,
      headers: imageHeaders(metadata.contentType, mode, true, metadata.engine ?? "passthrough"),
    });
  }

  const sourcePayload = await loadImageSource(source, projectRoot);
  if (!sourcePayload) {
    return new Response("Unable to read source image", { status: 404 });
  }

  const optimized = await optimizeImage(sourcePayload.bytes, sourcePayload.contentType, width, quality, preferredFormat);

  await fs.writeFile(payloadPath, optimized.bytes);
  await fs.writeFile(
    metaPath,
    JSON.stringify(
      {
        contentType: optimized.contentType,
        engine: optimized.engine,
      },
      null,
      2,
    ),
    "utf8",
  );

  return new Response(Buffer.from(optimized.bytes), {
    status: 200,
    headers: imageHeaders(optimized.contentType, mode, false, optimized.engine),
  });
}

function imageHeaders(
  contentType: string,
  mode: "development" | "production",
  cached: boolean,
  engine: "sharp" | "passthrough",
): HeadersInit {
  return {
    "content-type": contentType,
    "cache-control": mode === "production" ? "public, max-age=31536000, immutable" : "public, max-age=0, must-revalidate",
    vary: "Accept",
    "x-trionic-image-cache": cached ? "HIT" : "MISS",
    "x-trionic-image-engine": engine,
  };
}

function isAllowedImageSource(source: string, allowedDomains: string[]): boolean {
  if (source.startsWith("/")) {
    return true;
  }

  try {
    const url = new URL(source);
    if (!isHttpProtocol(url.protocol)) {
      return false;
    }

    if (allowedDomains.length === 0) {
      return false;
    }

    const hostname = url.hostname.toLowerCase();
    return allowedDomains.some((domain) => domainMatches(hostname, domain.toLowerCase()));
  } catch {
    return false;
  }
}

function domainMatches(hostname: string, allowedDomain: string): boolean {
  if (allowedDomain.startsWith("*.")) {
    const suffix = allowedDomain.slice(2);
    return hostname === suffix || hostname.endsWith(`.${suffix}`);
  }

  return hostname === allowedDomain;
}

function isHttpProtocol(protocol: string): boolean {
  return protocol === "http:" || protocol === "https:";
}

function selectPreferredFormat(accept: string | null, allowedFormats: TrionicImageFormat[]): PreferredImageFormat {
  const header = accept ?? "";

  if (allowedFormats.includes("avif") && header.includes("image/avif")) {
    return "avif";
  }

  if (allowedFormats.includes("webp") && header.includes("image/webp")) {
    return "webp";
  }

  return "original";
}

async function resolveSourceCacheHint(source: string, projectRoot: string): Promise<string> {
  if (!source.startsWith("/")) {
    return "remote";
  }

  const localPath = resolveLocalPublicPath(source, projectRoot);
  if (!localPath || !existsSync(localPath)) {
    return "missing";
  }

  try {
    const stat = await fs.stat(localPath);
    return `${stat.size}:${Math.round(stat.mtimeMs)}`;
  } catch {
    return "unknown";
  }
}

async function loadImageSource(source: string, projectRoot: string): Promise<LoadedImageSource | null> {
  if (source.startsWith("/")) {
    const localPath = resolveLocalPublicPath(source, projectRoot);
    if (!localPath || !existsSync(localPath)) {
      return null;
    }

    const stat = await fs.stat(localPath);
    if (!stat.isFile()) {
      return null;
    }

    return {
      bytes: await fs.readFile(localPath),
      contentType: contentTypeFor(localPath),
    };
  }

  const response = await fetch(source);
  if (!response.ok) {
    return null;
  }

  return {
    bytes: new Uint8Array(await response.arrayBuffer()),
    contentType: response.headers.get("content-type") ?? "application/octet-stream",
  };
}

function resolveLocalPublicPath(source: string, projectRoot: string): string | null {
  const publicRoot = path.resolve(projectRoot, "public");
  const normalizedSource = source.replace(/^\/+/, "");
  const fullPath = path.resolve(publicRoot, normalizedSource);

  if (!fullPath.startsWith(`${publicRoot}${path.sep}`) && fullPath !== publicRoot) {
    return null;
  }

  return fullPath;
}

async function optimizeImage(
  sourceBytes: Uint8Array,
  sourceContentType: string,
  width: number,
  quality: number,
  preferredFormat: PreferredImageFormat,
): Promise<OptimizedImageResult> {
  const baseContentType = stripContentTypeParameters(sourceContentType);
  if (!canTransform(baseContentType)) {
    return {
      bytes: sourceBytes,
      contentType: baseContentType,
      engine: "passthrough",
    };
  }

  const sharp = await tryLoadSharp();
  if (!sharp) {
    return {
      bytes: sourceBytes,
      contentType: baseContentType,
      engine: "passthrough",
    };
  }

  try {
    const pipeline = sharp(Buffer.from(sourceBytes), { failOn: "none" }).rotate();
    pipeline.resize({ width, withoutEnlargement: true });

    if (preferredFormat === "avif") {
      pipeline.avif({ quality });
    } else if (preferredFormat === "webp") {
      pipeline.webp({ quality });
    } else {
      applyQualityForOriginalFormat(pipeline, baseContentType, quality);
    }

    const output = await pipeline.toBuffer({ resolveWithObject: true });
    const { bytes, format } = normalizeSharpOutput(output);

    return {
      bytes,
      contentType: formatToContentType(format) ?? targetContentType(baseContentType, preferredFormat),
      engine: "sharp",
    };
  } catch {
    return {
      bytes: sourceBytes,
      contentType: baseContentType,
      engine: "passthrough",
    };
  }
}

function normalizeSharpOutput(output: Uint8Array | SharpBufferResult): { bytes: Uint8Array; format?: string } {
  if (isSharpBufferResult(output)) {
    return {
      bytes: output.data,
      format: output.info?.format,
    };
  }

  return {
    bytes: output,
  };
}

function isSharpBufferResult(value: unknown): value is SharpBufferResult {
  return typeof value === "object" && value !== null && "data" in value;
}

function applyQualityForOriginalFormat(pipeline: SharpPipeline, contentType: string, quality: number): void {
  if (contentType === "image/jpeg") {
    pipeline.jpeg({ quality, mozjpeg: true });
    return;
  }

  if (contentType === "image/png") {
    pipeline.png({ quality, compressionLevel: 9 });
    return;
  }

  if (contentType === "image/webp") {
    pipeline.webp({ quality });
    return;
  }

  if (contentType === "image/avif") {
    pipeline.avif({ quality });
  }
}

function canTransform(contentType: string): boolean {
  return ["image/jpeg", "image/png", "image/webp", "image/avif"].includes(contentType);
}

function targetContentType(originalContentType: string, format: PreferredImageFormat): string {
  if (format === "avif") {
    return "image/avif";
  }

  if (format === "webp") {
    return "image/webp";
  }

  return originalContentType;
}

function stripContentTypeParameters(contentType: string): string {
  return contentType.split(";")[0]?.trim().toLowerCase() ?? "application/octet-stream";
}

function formatToContentType(format: string | undefined): string | undefined {
  if (!format) {
    return undefined;
  }

  switch (format.toLowerCase()) {
    case "jpeg":
    case "jpg":
      return "image/jpeg";
    case "png":
      return "image/png";
    case "webp":
      return "image/webp";
    case "avif":
      return "image/avif";
    default:
      return undefined;
  }
}

async function tryLoadSharp(): Promise<SharpFactory | null> {
  try {
    const dynamicImporter = new Function("return import(\"sharp\")") as () => Promise<{ default?: unknown }>;
    const module = await dynamicImporter();
    const candidate = module.default;
    if (typeof candidate === "function") {
      return candidate as SharpFactory;
    }
  } catch {
    // Optional dependency; passthrough mode is used when unavailable.
  }

  return null;
}

function clampInteger(value: string | null, fallback: number, min: number, max: number): number {
  const candidate = Number(value ?? "");
  if (!Number.isFinite(candidate)) {
    return clampNumber(fallback, min, max);
  }

  return clampNumber(Math.round(candidate), min, max);
}

function clampNumber(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function safeDecodeURIComponent(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
