import { defineConfig } from "./config";
export { defineConfig } from "./config";
export type { TrionicConfig, TrionicManifest, TrionicRequest, TrionicImagesConfig, TrionicFontsConfig, TrionicAIConfig, TrionicServerConfig, } from "./types";
export { TrionicResponse } from "./types";
export declare function dev(projectRoot?: string): Promise<void>;
export declare function build(projectRoot?: string): Promise<void>;
export declare function start(projectRoot?: string): Promise<void>;
export { defineConfig as createConfig };
