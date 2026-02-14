import { existsSync } from "node:fs";
import path from "node:path";
import { handleImageOptimizerRequest } from "./image-optimizer";
import { importModuleFromProject } from "./module-loader";
import { renderPageDocument } from "./renderer";
import { matchRoute } from "./routing";
import { tryServeStaticFile } from "./static";
import type { TrionicConfig, TrionicManifest, TrionicRequest, TrionicResponse, RouteRecord } from "./types";
import { handleFontProxyRequest } from "./font-proxy";

export interface ServerState {
  projectRoot: string;
  mode: "development" | "production";
  config: TrionicConfig;
  manifest: TrionicManifest;
}

export function createRequestHandler(getState: () => ServerState) {
  return async function handleRequest(request: Request): Promise<Response> {
    const state = getState();
    const url = new URL(request.url);
    const pathname = url.pathname;

    if (pathname === "/_trionic/dev-hmr.js" && state.mode === "development") {
      return devHmrClientResponse();
    }

    if (pathname.startsWith("/_trionic/client/")) {
      return (
        (await tryServeStaticFile(path.join(state.projectRoot, ".trionic", "client"), pathname.replace("/_trionic/client", ""))) ??
        new Response("Client asset not found", { status: 404 })
      );
    }

    if (pathname === "/__trionic/image") {
      return handleImageOptimizerRequest(request, state.projectRoot, state.config, state.mode);
    }

    if (pathname === "/__trionic/font") {
      return handleFontProxyRequest(request, state.projectRoot, state.config, state.mode);
    }

    const middlewareResponse = await runMiddleware(state, request);
    if (middlewareResponse) {
      return middlewareResponse;
    }

    const publicRoot =
      state.mode === "production"
        ? path.join(state.projectRoot, ".trionic", "client", "public")
        : path.join(state.projectRoot, "public");
    const staticResponse = await tryServeStaticFile(publicRoot, pathname);
    if (staticResponse) {
      return staticResponse;
    }

    const apiMatch = matchRoute(state.manifest.routes.api, pathname);
    if (apiMatch) {
      return runApiRoute(state, apiMatch.route, apiMatch.params, request);
    }

    const pageMatch = matchRoute(state.manifest.routes.pages, pathname);
    if (pageMatch) {
      return renderPageDocument({
        projectRoot: state.projectRoot,
        config: state.config,
        manifest: state.manifest,
        mode: state.mode,
        route: pageMatch.route,
        params: pageMatch.params,
        request,
        includeDevClient: state.mode === "development",
      });
    }

    return new Response("Not Found", {
      status: 404,
      headers: {
        "content-type": "text/plain; charset=utf-8",
      },
    });
  };
}

async function runMiddleware(state: ServerState, request: Request): Promise<Response | null> {
  const relative = state.manifest.routes.middlewareFile;
  if (!relative) {
    return null;
  }

  const modulePath = state.mode === "production" ? toServerFile(relative) : relative;
  if (!existsSync(path.join(state.projectRoot, modulePath))) {
    return null;
  }

  const middleware = await importModuleFromProject<Record<string, unknown>>(
    state.projectRoot,
    modulePath,
    state.mode === "development",
  );

  const middlewareFn = middleware.default as
    | ((request: Request) => Response | Promise<Response | void> | void)
    | undefined;
  if (!middlewareFn) {
    return null;
  }

  const outcome = await middlewareFn(request);
  if (outcome instanceof Response) {
    return outcome;
  }

  return null;
}

async function runApiRoute(
  state: ServerState,
  route: RouteRecord,
  params: Record<string, string>,
  request: Request,
): Promise<Response> {
  const file = state.mode === "production" && route.serverFile ? route.serverFile : route.file;
  const module = await importModuleFromProject<Record<string, unknown>>(
    state.projectRoot,
    file,
    state.mode === "development",
  );

  const method = request.method.toUpperCase();
  const handler =
    (module[method] as ((request: TrionicRequest) => Promise<Response | TrionicResponse> | Response | TrionicResponse) | undefined) ??
    (method === "HEAD"
      ? (module.GET as ((request: TrionicRequest) => Promise<Response | TrionicResponse> | Response | TrionicResponse) | undefined)
      : undefined);

  if (!handler) {
    return new Response("Method Not Allowed", {
      status: 405,
      headers: {
        allow: Object.keys(module)
          .filter((key) => ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"].includes(key))
          .join(", "),
      },
    });
  }

  const withParams = request as TrionicRequest;
  withParams.params = params;

  const response = await handler(withParams);
  if (response instanceof Response) {
    return response;
  }

  return new Response("Invalid API response", { status: 500 });
}

function toServerFile(relativePath: string): string {
  return relativePath.replace(/\.(tsx|ts|jsx|js)$/u, ".js");
}

function devHmrClientResponse(): Response {
  const script = `
const source = new EventSource('/_trionic/hmr');
source.onmessage = (event) => {
  if (event.data === 'reload') {
    window.location.reload();
  }
};
`;

  return new Response(script, {
    status: 200,
    headers: {
      "content-type": "application/javascript; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}
