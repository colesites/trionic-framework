import type { TrionicConfig } from "./types";
export declare function handleImageOptimizerRequest(request: Request, projectRoot: string, config: TrionicConfig, mode: "development" | "production"): Promise<Response>;
