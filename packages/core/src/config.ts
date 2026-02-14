import { existsSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { TrionicConfig } from "./types";

export const defaultConfig: TrionicConfig = {
  images: {
    domains: [],
    formats: ["webp", "avif", "original"],
    deviceSizes: [640, 768, 1024, 1280],
    quality: 75,
  },
  fonts: {
    allowRemote: true,
  },
  ai: {
    defaultProvider: "openai",
    defaultModel: "gpt-4.1-mini",
  },
  server: {
    port: 3000,
    host: "0.0.0.0",
  },
};

export function defineConfig<T extends Partial<TrionicConfig>>(config: T): T {
  return config;
}

export interface LoadedConfig {
  config: TrionicConfig;
  configPath?: string;
}

export async function loadConfig(projectRoot: string, dev = false): Promise<LoadedConfig> {
  const configPath = findConfigPath(projectRoot);
  if (!configPath) {
    return { config: defaultConfig };
  }

  const moduleUrl = `${pathToFileURL(configPath).href}${dev ? `?t=${Date.now()}` : ""}`;
  const loaded = await import(moduleUrl);
  const candidate = loaded.default ?? loaded.config ?? {};

  return {
    config: mergeConfig(defaultConfig, candidate),
    configPath,
  };
}

function findConfigPath(projectRoot: string): string | undefined {
  const files = ["trionic.config.ts", "trionic.config.mts", "trionic.config.js", "trionic.config.mjs"];
  for (const file of files) {
    const fullPath = path.join(projectRoot, file);
    if (existsSync(fullPath)) {
      return fullPath;
    }
  }

  return undefined;
}

function mergeConfig(base: TrionicConfig, value: Partial<TrionicConfig>): TrionicConfig {
  return {
    images: {
      ...base.images,
      ...(value.images ?? {}),
    },
    fonts: {
      ...base.fonts,
      ...(value.fonts ?? {}),
    },
    ai: {
      ...base.ai,
      ...(value.ai ?? {}),
    },
    server: {
      ...base.server,
      ...(value.server ?? {}),
    },
  };
}

export function resolveAppDir(projectRoot: string): string {
  return path.join(projectRoot, "app");
}
