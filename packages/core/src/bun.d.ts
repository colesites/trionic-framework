export interface BunBuildResult {
    success: boolean;
    outputs?: Array<{
        path: string;
    }>;
    logs?: Array<{
        message: string;
    }>;
}
export interface BunRuntime {
    build(options: Record<string, unknown>): Promise<BunBuildResult>;
}
export declare function getBunRuntime(): BunRuntime;
