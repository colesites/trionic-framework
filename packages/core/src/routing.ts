import { existsSync } from "node:fs";
import { promises as fs } from "node:fs";
import path from "node:path";
import type { RouteRecord, RouteScanResult } from "./types";
import { ensureLeadingSlash, toPosix } from "./utils/path";

const PAGE_FILE = /^page\.(tsx|ts|jsx|js)$/;
const API_FILE = /^route\.(tsx|ts|jsx|js)$/;
const LAYOUT_FILE = /^layout\.(tsx|ts|jsx|js)$/;
const ERROR_FILE = /^error\.(tsx|ts|jsx|js)$/;
const LOADING_FILE = /^loading\.(tsx|ts|jsx|js)$/;

export async function scanRoutes(projectRoot: string): Promise<RouteScanResult> {
  const appDir = path.join(projectRoot, "app");
  if (!existsSync(appDir)) {
    return { pages: [], api: [] };
  }

  const files = await walkFiles(appDir);
  const layoutMap = new Map<string, string>();
  const errorMap = new Map<string, string>();
  const loadingMap = new Map<string, string>();

  for (const file of files) {
    const rel = toPosix(path.relative(appDir, file));
    const base = path.basename(rel);
    const dir = normalizeDir(path.dirname(rel));

    if (LAYOUT_FILE.test(base)) {
      layoutMap.set(dir, toPosix(path.join("app", rel)));
    }
    if (ERROR_FILE.test(base)) {
      errorMap.set(dir, toPosix(path.join("app", rel)));
    }
    if (LOADING_FILE.test(base)) {
      loadingMap.set(dir, toPosix(path.join("app", rel)));
    }
  }

  const pages: RouteRecord[] = [];
  const api: RouteRecord[] = [];
  let pageIndex = 0;
  let apiIndex = 0;

  for (const file of files) {
    const rel = toPosix(path.relative(appDir, file));
    const base = path.basename(rel);
    const dir = normalizeDir(path.dirname(rel));

    if (PAGE_FILE.test(base)) {
      const parsed = toRouteParts(dir);
      pages.push({
        id: `page_${pageIndex++}`,
        kind: "page",
        routePath: parsed.routePath,
        regexSource: parsed.regexSource,
        paramNames: parsed.paramNames,
        file: toPosix(path.join("app", rel)),
        layouts: collectAncestorFiles(dir, layoutMap),
        errorFile: findNearestFile(dir, errorMap),
        loadingFile: findNearestFile(dir, loadingMap),
        isClient: await detectUseClient(file),
      });
      continue;
    }

    if (isApiRoute(rel, base)) {
      const apiDir = normalizeDir(dir.replace(/^api\/?/, ""));
      const parsed = toRouteParts(apiDir, "/api");
      api.push({
        id: `api_${apiIndex++}`,
        kind: "api",
        routePath: parsed.routePath,
        regexSource: parsed.regexSource,
        paramNames: parsed.paramNames,
        file: toPosix(path.join("app", rel)),
        layouts: [],
        isClient: false,
      });
    }
  }

  pages.sort(sortRoutes);
  api.sort(sortRoutes);

  const middlewareFile = existsSync(path.join(projectRoot, "middleware.ts")) ? "middleware.ts" : undefined;

  return {
    pages,
    api,
    middlewareFile,
  };
}

function normalizeDir(value: string): string {
  if (value === "." || value === "") {
    return "";
  }

  return toPosix(value);
}

function isApiRoute(rel: string, base: string): boolean {
  return API_FILE.test(base) && (rel === `api/${base}` || rel.startsWith("api/"));
}

function collectAncestorFiles(currentDir: string, fileMap: Map<string, string>): string[] {
  const segments = currentDir ? currentDir.split("/") : [];
  const values: string[] = [];

  const dirs = [""];
  for (let i = 1; i <= segments.length; i += 1) {
    dirs.push(segments.slice(0, i).join("/"));
  }

  for (const dir of dirs) {
    const file = fileMap.get(dir);
    if (file) {
      values.push(file);
    }
  }

  return values;
}

function findNearestFile(currentDir: string, fileMap: Map<string, string>): string | undefined {
  const segments = currentDir ? currentDir.split("/") : [];

  for (let depth = segments.length; depth >= 0; depth -= 1) {
    const key = segments.slice(0, depth).join("/");
    const match = fileMap.get(key);
    if (match) {
      return match;
    }
  }

  return undefined;
}

interface RouteParts {
  routePath: string;
  regexSource: string;
  paramNames: string[];
}

function toRouteParts(dir: string, prefix = ""): RouteParts {
  const segments = dir ? dir.split("/") : [];
  const paramNames: string[] = [];
  const routeSegments: string[] = [];
  const regexSegments: string[] = [];

  for (const segment of segments) {
    if (!segment) {
      continue;
    }

    if (segment.startsWith("[[...") && segment.endsWith("]]")) {
      const param = segment.slice(5, -2);
      paramNames.push(param);
      routeSegments.push(`:${param}*`);
      regexSegments.push("(?:/(.*))?");
      continue;
    }

    if (segment.startsWith("[...") && segment.endsWith("]")) {
      const param = segment.slice(4, -1);
      paramNames.push(param);
      routeSegments.push(`:${param}*`);
      regexSegments.push("/(.+)");
      continue;
    }

    if (segment.startsWith("[") && segment.endsWith("]")) {
      const param = segment.slice(1, -1);
      paramNames.push(param);
      routeSegments.push(`:${param}`);
      regexSegments.push("/([^/]+)");
      continue;
    }

    routeSegments.push(segment);
    regexSegments.push(`/${escapeRegex(segment)}`);
  }

  const prefixSegment = prefix.replace(/^\/+|\/+$/g, "");
  const allRouteSegments = [...(prefixSegment ? [prefixSegment] : []), ...routeSegments];
  const routePath = allRouteSegments.length > 0 ? ensureLeadingSlash(allRouteSegments.join("/")) : "/";
  const regexPrefix = prefixSegment ? `/${escapeRegex(prefixSegment)}` : "";
  const regexBody = regexSegments.length > 0 ? regexSegments.join("") : "";
  const regexSource = regexPrefix && !regexBody
    ? `^${regexPrefix}/?$`
    : !regexPrefix && !regexBody
      ? "^/$"
      : `^${regexPrefix}${regexBody}/?$`;

  return {
    routePath,
    regexSource,
    paramNames,
  };
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function sortRoutes(a: RouteRecord, b: RouteRecord): number {
  return scoreRoute(b.routePath) - scoreRoute(a.routePath);
}

function scoreRoute(routePath: string): number {
  return routePath
    .split("/")
    .filter(Boolean)
    .reduce((score, segment) => {
      if (segment.startsWith(":")) {
        return score + 1;
      }

      return score + 4;
    }, 0);
}

async function walkFiles(dir: string): Promise<string[]> {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files: string[] = [];

  await Promise.all(
    entries.map(async (entry) => {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        files.push(...(await walkFiles(fullPath)));
        return;
      }

      if (entry.isFile()) {
        files.push(fullPath);
      }
    }),
  );

  return files;
}

async function detectUseClient(filePath: string): Promise<boolean> {
  const handle = await fs.open(filePath, "r");
  try {
    const buffer = Buffer.alloc(192);
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
    const firstChunk = buffer.toString("utf8", 0, bytesRead).trimStart();
    return firstChunk.startsWith('"use client"') || firstChunk.startsWith("'use client'");
  } finally {
    await handle.close();
  }
}

export function matchRoute(
  routes: RouteRecord[],
  pathname: string,
): { route: RouteRecord; params: Record<string, string> } | null {
  for (const route of routes) {
    const regex = new RegExp(route.regexSource);
    const match = regex.exec(pathname);
    if (!match) {
      continue;
    }

    const params: Record<string, string> = {};
    route.paramNames.forEach((name, index) => {
      params[name] = decodeURIComponent(match[index + 1] ?? "");
    });

    return { route, params };
  }

  return null;
}
