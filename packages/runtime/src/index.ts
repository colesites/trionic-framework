import { createElement, type ComponentType } from "react";
import { hydrateRoot, type Root } from "react-dom/client";

export interface ClientRouteModule {
  id: string;
  routePath: string;
  regexSource: string;
  paramNames: string[];
  page: Record<string, unknown>;
  layouts: Array<Record<string, unknown>>;
}

export interface BootTrionicOptions {
  routes: ClientRouteModule[];
  initialData?: unknown;
}

export interface NavigateOptions {
  replace?: boolean;
  scroll?: boolean;
}

interface RuntimeState {
  routes: ClientRouteModule[];
  root?: Root;
}

declare global {
  interface Window {
    __TRIONIC_DATA?: {
      pathname?: string;
      search?: string;
      params?: Record<string, string>;
    };
    __TRIONIC_NAVIGATE?: (href: string, options?: NavigateOptions) => void;
    __TRIONIC_PREFETCH?: (href: string) => Promise<void>;
  }
}

let runtimeState: RuntimeState | null = null;

export function bootTrionic(options: BootTrionicOptions): void {
  if (typeof window === "undefined") {
    return;
  }

  runtimeState = {
    routes: options.routes,
  };

  window.__TRIONIC_NAVIGATE = navigate;
  window.__TRIONIC_PREFETCH = prefetch;

  renderUrl(new URL(window.location.href), true, true);

  window.addEventListener("popstate", () => {
    renderUrl(new URL(window.location.href), true, true, false);
  });
}

export function navigate(href: string, options: NavigateOptions = {}): void {
  if (typeof window === "undefined") {
    return;
  }

  const nextUrl = new URL(href, window.location.origin);
  renderUrl(nextUrl, Boolean(options.replace), false, options.scroll !== false);
}

export async function prefetch(href: string): Promise<void> {
  if (typeof window === "undefined") {
    return;
  }

  try {
    const url = new URL(href, window.location.origin);
    await fetch(url.toString(), {
      method: "GET",
      headers: {
        "x-trionic-prefetch": "1",
      },
    });
  } catch {
    // Prefetch failures should never break navigation.
  }
}

function renderUrl(url: URL, replaceHistory: boolean, skipHistoryWrite: boolean, scrollToTop = true): void {
  if (!runtimeState) {
    return;
  }

  const match = matchClientRoute(runtimeState.routes, url.pathname);
  if (!match) {
    window.location.assign(url.toString());
    return;
  }

  const rootElement = document.getElementById("__trionic_root");
  if (!rootElement) {
    return;
  }

  const tree = buildRouteTree(match.route, match.params, url);

  if (!runtimeState.root) {
    runtimeState.root = hydrateRoot(rootElement, tree);
  } else {
    runtimeState.root.render(tree);
  }

  if (!skipHistoryWrite) {
    const method = replaceHistory ? "replaceState" : "pushState";
    window.history[method](null, "", url.toString());
  }

  if (scrollToTop) {
    window.scrollTo({ top: 0, behavior: "auto" });
  }
}

function buildRouteTree(
  route: ClientRouteModule,
  params: Record<string, string>,
  url: URL,
): ReturnType<typeof createElement> {
  const Page = route.page.default as ComponentType<Record<string, unknown>> | undefined;
  if (!Page) {
    throw new Error(`Route ${route.routePath} is missing a default page export.`);
  }

  const searchParams = Object.fromEntries(url.searchParams.entries());

  let element = createElement(Page, {
    params,
    searchParams,
  });

  for (let index = route.layouts.length - 1; index >= 0; index -= 1) {
    const layoutModule = route.layouts[index];
    if (!layoutModule) {
      continue;
    }

    const Layout = layoutModule.default as ComponentType<Record<string, unknown>> | undefined;
    if (!Layout) {
      continue;
    }

    element = createElement(Layout, {
      params,
      children: element,
    });
  }

  return element;
}

function matchClientRoute(
  routes: ClientRouteModule[],
  pathname: string,
): { route: ClientRouteModule; params: Record<string, string> } | null {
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
