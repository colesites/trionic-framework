export interface BunBuildResult {
  success: boolean;
  outputs?: Array<{ path: string }>;
  logs?: Array<{ message: string }>;
}

export interface BunRuntime {
  build(options: Record<string, unknown>): Promise<BunBuildResult>;
}

export function getBunRuntime(): BunRuntime {
  const runtime = (globalThis as { Bun?: BunRuntime }).Bun;
  if (!runtime) {
    throw new Error("Trionic build/dev commands must run in Bun.");
  }

  return runtime;
}
