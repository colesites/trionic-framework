export type TrionicImageFormat = "webp" | "avif" | "original";

export interface TrionicImagesConfig {
  domains: string[];
  formats: TrionicImageFormat[];
  deviceSizes: number[];
  quality: number;
}

export interface TrionicFontsConfig {
  allowRemote: boolean;
}

export interface TrionicAIConfig {
  defaultProvider: "openai" | "anthropic" | "gemini";
  defaultModel: string;
}

export interface TrionicServerConfig {
  port: number;
  host: string;
}

export interface TrionicConfig {
  images: TrionicImagesConfig;
  fonts: TrionicFontsConfig;
  ai: TrionicAIConfig;
  server: TrionicServerConfig;
}

export interface RouteRecord {
  id: string;
  kind: "page" | "api";
  routePath: string;
  regexSource: string;
  paramNames: string[];
  file: string;
  serverFile?: string;
  layouts: string[];
  layoutServerFiles?: string[];
  errorFile?: string;
  errorServerFile?: string;
  loadingFile?: string;
  loadingServerFile?: string;
  isClient: boolean;
}

export interface RouteScanResult {
  pages: RouteRecord[];
  api: RouteRecord[];
  middlewareFile?: string;
}

export interface TrionicManifest {
  generatedAt: string;
  mode: "development" | "production";
  assets: {
    clientMain: string;
  };
  routes: RouteScanResult;
}

export interface ScriptDescriptor {
  src?: string;
  id?: string;
  content?: string;
  strategy?: "beforeInteractive" | "afterInteractive" | "lazyOnload";
  attributes?: Record<string, string | boolean | undefined>;
}

export interface FontPreloadLink {
  rel: "preload" | "stylesheet";
  href: string;
  as?: "font" | "style" | "fetch";
  type?: string;
  crossOrigin?: "anonymous" | "use-credentials";
}

export interface TrionicRequest extends Request {
  params: Record<string, string>;
}

export class TrionicResponse extends Response {
  static json(data: unknown, init?: ResponseInit): TrionicResponse {
    const headers = new Headers(init?.headers);
    if (!headers.has("content-type")) {
      headers.set("content-type", "application/json; charset=utf-8");
    }

    return new TrionicResponse(JSON.stringify(data), {
      ...init,
      headers,
    });
  }
}
