import type { TrionicManifest, RouteRecord } from "./types";
interface RenderPageArgs {
    projectRoot: string;
    manifest: TrionicManifest;
    mode: "development" | "production";
    route: RouteRecord;
    params: Record<string, string>;
    request: Request;
    includeDevClient: boolean;
}
export declare function renderPageDocument(args: RenderPageArgs): Promise<Response>;
export {};
