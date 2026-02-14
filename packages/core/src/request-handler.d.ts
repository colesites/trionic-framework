import type { TrionicConfig, TrionicManifest } from "./types";
export interface ServerState {
    projectRoot: string;
    mode: "development" | "production";
    config: TrionicConfig;
    manifest: TrionicManifest;
}
export declare function createRequestHandler(getState: () => ServerState): (request: Request) => Promise<Response>;
