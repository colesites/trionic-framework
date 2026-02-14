import path from "node:path";
import { defineConfig } from "./config";
import { buildProductionArtifacts } from "./build";
import { dev as runDevServer } from "./dev-server";
import { start as runProdServer } from "./prod-server";
import { printRoutesTable, logInfo } from "./utils/log";

export { defineConfig } from "./config";
export type {
  TrionicConfig,
  TrionicManifest,
  TrionicRequest,
  TrionicImagesConfig,
  TrionicFontsConfig,
  TrionicAIConfig,
  TrionicServerConfig,
} from "./types";
export { TrionicResponse } from "./types";

export async function dev(projectRoot = process.cwd()): Promise<void> {
  await runDevServer(path.resolve(projectRoot));
}

export async function build(projectRoot = process.cwd()): Promise<void> {
  const output = await buildProductionArtifacts(path.resolve(projectRoot));
  printRoutesTable(output.manifest.routes.pages, output.manifest.routes.api);
  logInfo("Build completed in .trionic/");
}

export async function start(projectRoot = process.cwd()): Promise<void> {
  await runProdServer(path.resolve(projectRoot));
}

export { defineConfig as createConfig };
