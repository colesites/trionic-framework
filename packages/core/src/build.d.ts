import type { TrionicConfig, TrionicManifest } from "./types";
export interface BuildOutput {
    config: TrionicConfig;
    manifest: TrionicManifest;
}
export declare function prepareDevArtifacts(projectRoot: string): Promise<BuildOutput>;
export declare function buildProductionArtifacts(projectRoot: string): Promise<BuildOutput>;
