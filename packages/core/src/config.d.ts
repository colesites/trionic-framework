import type { TrionicConfig } from "./types";
export declare const defaultConfig: TrionicConfig;
export declare function defineConfig<T extends Partial<TrionicConfig>>(config: T): T;
export interface LoadedConfig {
    config: TrionicConfig;
    configPath?: string;
}
export declare function loadConfig(projectRoot: string, dev?: boolean): Promise<LoadedConfig>;
export declare function resolveAppDir(projectRoot: string): string;
