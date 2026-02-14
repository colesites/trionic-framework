import type { TrionicManifest } from "./types";
export declare function writeManifest(projectRoot: string, manifest: TrionicManifest): Promise<void>;
export declare function readManifest(projectRoot: string): Promise<TrionicManifest>;
