import { existsSync } from "node:fs";
import { promises as fs } from "node:fs";
import path from "node:path";
import { getBunRuntime } from "./bun";
import { loadConfig } from "./config";
import { writeManifest } from "./manifest";
import { scanRoutes } from "./routing";
import { copyDirectory } from "./static";
import type { TrionicConfig, TrionicManifest, RouteRecord, RouteScanResult } from "./types";
import { toPosix, withLeadingDotSlash } from "./utils/path";

export interface BuildOutput {
  config: TrionicConfig;
  manifest: TrionicManifest;
}

export async function prepareDevArtifacts(projectRoot: string): Promise<BuildOutput> {
  const { config } = await loadConfig(projectRoot, true);
  const routes = await scanRoutes(projectRoot);
  await ensureBuildDirectories(projectRoot);
  await buildClientBundle(projectRoot, routes, true);

  const manifest: TrionicManifest = {
    generatedAt: new Date().toISOString(),
    mode: "development",
    assets: {
      clientMain: "/_trionic/client/main.js",
    },
    routes,
  };

  await writeManifest(projectRoot, manifest);

  return {
    config,
    manifest,
  };
}

export async function buildProductionArtifacts(projectRoot: string): Promise<BuildOutput> {
  const { config } = await loadConfig(projectRoot, false);
  const routes = await scanRoutes(projectRoot);
  await ensureBuildDirectories(projectRoot);
  await buildClientBundle(projectRoot, routes, false);
  const builtRoutes = await buildServerBundle(projectRoot, routes);

  await copyDirectory(path.join(projectRoot, "public"), path.join(projectRoot, ".trionic", "client", "public"));

  const manifest: TrionicManifest = {
    generatedAt: new Date().toISOString(),
    mode: "production",
    assets: {
      clientMain: "/_trionic/client/main.js",
    },
    routes: builtRoutes,
  };

  await writeManifest(projectRoot, manifest);

  return {
    config,
    manifest,
  };
}

async function ensureBuildDirectories(projectRoot: string): Promise<void> {
  await fs.mkdir(path.join(projectRoot, ".trionic", "generated"), { recursive: true });
  await fs.mkdir(path.join(projectRoot, ".trionic", "client"), { recursive: true });
  await fs.mkdir(path.join(projectRoot, ".trionic", "server"), { recursive: true });
  await fs.mkdir(path.join(projectRoot, ".trionic", "cache"), { recursive: true });
}

async function buildClientBundle(projectRoot: string, routes: RouteScanResult, dev: boolean): Promise<void> {
  const generatedDir = path.join(projectRoot, ".trionic", "generated");
  const entryFile = path.join(generatedDir, "main.tsx");
  const source = createClientEntrySource(projectRoot, routes.pages);
  await fs.writeFile(entryFile, source, "utf8");

  const bun = getBunRuntime();
  const result = await bun.build({
    entrypoints: [entryFile],
    outdir: path.join(projectRoot, ".trionic", "client"),
    target: "browser",
    format: "esm",
    sourcemap: dev ? "inline" : "external",
    minify: !dev,
    naming: "[name].js",
  });

  if (!result.success) {
    const details = (result.logs ?? []).map((log) => log.message).join("\n");
    throw new Error(`Client build failed\n${details}`);
  }
}

async function buildServerBundle(projectRoot: string, routes: RouteScanResult): Promise<RouteScanResult> {
  const entrypoints = collectServerEntrypoints(projectRoot, routes);
  if (entrypoints.length > 0) {
    const bun = getBunRuntime();
    const result = await bun.build({
      entrypoints,
      outdir: path.join(projectRoot, ".trionic", "server"),
      root: projectRoot,
      target: "node",
      format: "esm",
      sourcemap: "external",
      naming: "[dir]/[name].js",
      minify: false,
    });

    if (!result.success) {
      const details = (result.logs ?? []).map((log) => log.message).join("\n");
      throw new Error(`Server build failed\n${details}`);
    }
  }

  return {
    pages: routes.pages.map(withServerFiles),
    api: routes.api.map(withServerFiles),
    middlewareFile: routes.middlewareFile,
  };
}

function withServerFiles(route: RouteRecord): RouteRecord {
  return {
    ...route,
    serverFile: toServerFile(route.file),
    layoutServerFiles: route.layouts.map(toServerFile),
    errorServerFile: route.errorFile ? toServerFile(route.errorFile) : undefined,
    loadingServerFile: route.loadingFile ? toServerFile(route.loadingFile) : undefined,
  };
}

function toServerFile(relativePath: string): string {
  return relativePath.replace(/\.(tsx|ts|jsx|js)$/u, ".js");
}

function collectServerEntrypoints(projectRoot: string, routes: RouteScanResult): string[] {
  const files = new Set<string>();

  for (const route of [...routes.pages, ...routes.api]) {
    files.add(path.join(projectRoot, route.file));
    route.layouts.forEach((layoutFile) => files.add(path.join(projectRoot, layoutFile)));
    if (route.errorFile) {
      files.add(path.join(projectRoot, route.errorFile));
    }
    if (route.loadingFile) {
      files.add(path.join(projectRoot, route.loadingFile));
    }
  }

  if (routes.middlewareFile) {
    files.add(path.join(projectRoot, routes.middlewareFile));
  }

  return [...files].filter((filePath) => existsSync(filePath));
}

function createClientEntrySource(projectRoot: string, routes: RouteRecord[]): string {
  const generatedDir = path.join(projectRoot, ".trionic", "generated");
  const imports: string[] = [];
  const moduleNames = new Map<string, string>();
  let index = 0;

  const importFor = (file: string): string => {
    const existing = moduleNames.get(file);
    if (existing) {
      return existing;
    }

    const name = `mod_${index++}`;
    const absolute = path.join(projectRoot, file);
    const relativeImport = withLeadingDotSlash(toPosix(path.relative(generatedDir, absolute)));
    imports.push(`import * as ${name} from \"${relativeImport}\";`);
    moduleNames.set(file, name);
    return name;
  };

  const routesLiteral = routes
    .map((route) => {
      const pageRef = importFor(route.file);
      const layoutRefs = route.layouts.map(importFor);

      return `{
  id: ${JSON.stringify(route.id)},
  routePath: ${JSON.stringify(route.routePath)},
  regexSource: ${JSON.stringify(route.regexSource)},
  paramNames: ${JSON.stringify(route.paramNames)},
  page: ${pageRef},
  layouts: [${layoutRefs.join(", ")}],
}`;
    })
    .join(",\n");

  return `import { bootTrionic } from "trionic/runtime";
${imports.join("\n")}

const routes = [
${routesLiteral}
];

bootTrionic({
  routes,
  initialData: (window as { __TRIONIC_DATA?: unknown }).__TRIONIC_DATA,
});
`;
}
