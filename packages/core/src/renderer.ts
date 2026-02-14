import { createElement, type ComponentType } from "react";
import { renderToString } from "react-dom/server";
import { importModuleFromProject } from "./module-loader";
import type { FontPreloadLink, TrionicConfig, TrionicManifest, RouteRecord, ScriptDescriptor } from "./types";

interface RenderPageArgs {
  projectRoot: string;
  config: TrionicConfig;
  manifest: TrionicManifest;
  mode: "development" | "production";
  route: RouteRecord;
  params: Record<string, string>;
  request: Request;
  includeDevClient: boolean;
}

interface RenderedPage {
  html: string;
  preloadLinks: FontPreloadLink[];
  scripts: ScriptDescriptor[];
}

export async function renderPageDocument(args: RenderPageArgs): Promise<Response> {
  const { projectRoot, config, mode, route, params, request, includeDevClient, manifest } = args;
  const fresh = mode === "development";
  const pageModulePath = selectModulePath(mode, route.file, route.serverFile);

  const pageModule = await importModuleFromProject<Record<string, unknown>>(projectRoot, pageModulePath, fresh);
  const layoutModules = await Promise.all(
    route.layouts.map((layoutFile, index) =>
      importModuleFromProject<Record<string, unknown>>(
        projectRoot,
        selectModulePath(mode, layoutFile, route.layoutServerFiles?.[index]),
        fresh,
      ),
    ),
  );

  const sourceModules = [pageModule, ...layoutModules];
  const imageDeviceSizes = normalizeDeviceSizes(config.images.deviceSizes);

  const globalImageSizes = globalThis as {
    __TRIONIC_IMAGE_DEVICE_SIZES__?: number[];
  };
  const previousImageSizes = globalImageSizes.__TRIONIC_IMAGE_DEVICE_SIZES__;
  globalImageSizes.__TRIONIC_IMAGE_DEVICE_SIZES__ = imageDeviceSizes;

  let rendered: RenderedPage;

  try {
    try {
      rendered = renderTree({
        pageModule,
        layoutModules,
        params,
        request,
        sourceModules,
      });
    } catch (error) {
      if (!route.errorFile) {
        const message = error instanceof Error ? error.stack ?? error.message : String(error);
        return new Response(`<pre>${escapeHtml(message)}</pre>`, {
          status: 500,
          headers: {
            "content-type": "text/html; charset=utf-8",
          },
        });
      }

      const errorModule = await importModuleFromProject<Record<string, unknown>>(
        projectRoot,
        selectModulePath(mode, route.errorFile, route.errorServerFile),
        fresh,
      );

      const ErrorComponent = errorModule.default as ComponentType<{ error: Error }> | undefined;
      if (!ErrorComponent) {
        return new Response("Error boundary missing default export", { status: 500 });
      }

      const wrappedError = error instanceof Error ? error : new Error(String(error));
      const html = renderToString(createElement(ErrorComponent, { error: wrappedError }));
      rendered = {
        html,
        preloadLinks: [],
        scripts: [],
      };
    }
  } finally {
    globalImageSizes.__TRIONIC_IMAGE_DEVICE_SIZES__ = previousImageSizes;
  }

  const pageUrl = new URL(request.url);
  const title = selectTitle(pageModule);
  const bootstrap = {
    routeId: route.id,
    pathname: pageUrl.pathname,
    search: pageUrl.search,
    params,
  };

  const beforeInteractive = rendered.scripts.filter((item) => (item.strategy ?? "afterInteractive") === "beforeInteractive");
  const afterInteractive = rendered.scripts.filter((item) => (item.strategy ?? "afterInteractive") === "afterInteractive");
  const lazyScripts = rendered.scripts.filter((item) => item.strategy === "lazyOnload");

  const doc = [
    "<!doctype html>",
    "<html lang=\"en\">",
    "<head>",
    "<meta charset=\"utf-8\" />",
    "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\" />",
    `<title>${escapeHtml(title)}</title>`,
    ...rendered.preloadLinks.map(renderFontLink),
    ...beforeInteractive.map(renderScriptTag),
    "</head>",
    "<body>",
    `<div id=\"__trionic_root\">${rendered.html}</div>`,
    `<script>window.__TRIONIC_DATA=${serializeInlineData(bootstrap)};</script>`,
    `<script>window.__TRIONIC_IMAGE_DEVICE_SIZES=${serializeInlineData(imageDeviceSizes)};</script>`,
    `<script type=\"module\" src=\"${manifest.assets.clientMain}\"></script>`,
    includeDevClient ? "<script type=\"module\" src=\"/_trionic/dev-hmr.js\"></script>" : "",
    ...afterInteractive.map(renderScriptTag),
    ...lazyScripts.map(renderLazyScript),
    "</body>",
    "</html>",
  ]
    .filter(Boolean)
    .join("\n");

  return new Response(doc, {
    status: 200,
    headers: {
      "content-type": "text/html; charset=utf-8",
    },
  });
}

function renderTree(args: {
  pageModule: Record<string, unknown>;
  layoutModules: Array<Record<string, unknown>>;
  params: Record<string, string>;
  request: Request;
  sourceModules: Array<Record<string, unknown>>;
}): RenderedPage {
  const Page = args.pageModule.default as ComponentType<Record<string, unknown>> | undefined;
  if (!Page) {
    throw new Error("Page module missing default export");
  }

  const globalScripts = globalThis as { __TRIONIC_SCRIPTS__?: ScriptDescriptor[] };
  globalScripts.__TRIONIC_SCRIPTS__ = [];

  const searchParams = Object.fromEntries(new URL(args.request.url).searchParams.entries());

  let element = createElement(Page, {
    params: args.params,
    searchParams,
  });

  for (let index = args.layoutModules.length - 1; index >= 0; index -= 1) {
    const layoutModule = args.layoutModules[index];
    if (!layoutModule) {
      continue;
    }

    const Layout = layoutModule.default as ComponentType<Record<string, unknown>> | undefined;
    if (!Layout) {
      continue;
    }

    element = createElement(Layout, {
      params: args.params,
      children: element,
    });
  }

  const html = renderToString(element);
  const scripts = globalScripts.__TRIONIC_SCRIPTS__ ?? [];
  globalScripts.__TRIONIC_SCRIPTS__ = [];

  return {
    html,
    scripts,
    preloadLinks: collectFontPreloads(args.sourceModules),
  };
}

function collectFontPreloads(modules: Array<Record<string, unknown>>): FontPreloadLink[] {
  const preloadLinks: FontPreloadLink[] = [];
  const seen = new Set<string>();

  for (const module of modules) {
    const fonts = normalizeFontExports(module);
    for (const item of fonts) {
      const links = Array.isArray(item.preloadLinks) ? (item.preloadLinks as FontPreloadLink[]) : [];
      for (const link of links) {
        const key = `${link.rel}:${link.href}:${link.as ?? ""}`;
        if (seen.has(key)) {
          continue;
        }

        seen.add(key);
        preloadLinks.push(link);
      }
    }
  }

  return preloadLinks;
}

function normalizeFontExports(module: Record<string, unknown>): Array<{ preloadLinks?: unknown }> {
  const value = module.fonts;
  if (!value) {
    return [];
  }

  if (Array.isArray(value)) {
    return value as Array<{ preloadLinks?: unknown }>;
  }

  return [value as { preloadLinks?: unknown }];
}

function renderFontLink(link: FontPreloadLink): string {
  const attrs = [
    `rel=\"${escapeHtml(link.rel)}\"`,
    `href=\"${escapeHtml(link.href)}\"`,
    link.as ? `as=\"${escapeHtml(link.as)}\"` : "",
    link.type ? `type=\"${escapeHtml(link.type)}\"` : "",
    link.crossOrigin ? `crossorigin=\"${escapeHtml(link.crossOrigin)}\"` : "",
  ]
    .filter(Boolean)
    .join(" ");

  return `<link ${attrs} />`;
}

function renderScriptTag(script: ScriptDescriptor): string {
  const attrs: Record<string, string | boolean | undefined> = {
    ...(script.attributes ?? {}),
    ...(script.src ? { src: script.src } : {}),
    ...(script.id ? { id: script.id } : {}),
  };

  const serialized = Object.entries(attrs)
    .map(([key, value]) => {
      if (value === undefined || value === false) {
        return "";
      }

      if (value === true) {
        return key;
      }

      return `${key}=\"${escapeHtml(String(value))}\"`;
    })
    .filter(Boolean)
    .join(" ");

  if (script.content) {
    return `<script ${serialized}>${script.content}</script>`;
  }

  return `<script ${serialized}></script>`;
}

function renderLazyScript(script: ScriptDescriptor): string {
  if (!script.src) {
    return "";
  }

  const src = JSON.stringify(script.src);
  return `<script>window.addEventListener('load',function(){var s=document.createElement('script');s.src=${src};document.body.appendChild(s);},{once:true});</script>`;
}

function selectModulePath(mode: "development" | "production", sourceFile: string, builtFile?: string): string {
  if (mode === "production" && builtFile) {
    return builtFile;
  }

  return sourceFile;
}

function selectTitle(module: Record<string, unknown>): string {
  if (typeof module.title === "string") {
    return module.title;
  }

  return "Trionic App";
}

function serializeInlineData(input: unknown): string {
  return JSON.stringify(input).replace(/</g, "\\u003c");
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function normalizeDeviceSizes(values: number[]): number[] {
  const normalized = [...new Set(values.map((value) => Math.max(1, Math.round(value))).filter((value) => Number.isFinite(value)))].sort(
    (a, b) => a - b,
  );

  if (normalized.length > 0) {
    return normalized;
  }

  return [640, 768, 1024, 1280];
}
