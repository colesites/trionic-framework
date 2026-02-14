import type { TrionicConfig } from "./types";
export declare function handleFontProxyRequest(request: Request, projectRoot: string, config: TrionicConfig, mode: "development" | "production"): Promise<Response>;
