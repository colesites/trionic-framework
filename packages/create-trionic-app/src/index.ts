#!/usr/bin/env node

import { existsSync } from "node:fs";
import { promises as fs } from "node:fs";
import path from "node:path";
import { stdin, stdout } from "node:process";
import { createInterface } from "node:readline/promises";
import { fileURLToPath } from "node:url";
import { createNewProject } from "@trionic/cli/scaffold";

type PackageJson = {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
};

async function run(): Promise<void> {
  const initialName = process.argv[2];
  const projectName = initialName?.trim() ? initialName : await promptProjectName();
  const templateDir = await resolveTemplateDir();
  const packageVersionMap = await resolvePackageVersionMap();

  const result = await createNewProject(projectName, process.cwd(), {
    install: true,
    templateDir,
    packageVersionMap,
  });

  console.log(`\nCreated ${result.packageName} at ${result.targetDir}`);
  console.log("\nInstalled dependencies with Bun.");
  console.log("\nNext step:");
  console.log(`  cd ${result.requestedName}`);
  console.log("  bun run dev\n");
}

async function promptProjectName(): Promise<string> {
  const rl = createInterface({ input: stdin, output: stdout });
  try {
    const answer = (await rl.question("Project name (use ./ for current directory): ")).trim();
    return answer || "./";
  } finally {
    rl.close();
  }
}

async function resolveTemplateDir(): Promise<string> {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(here, "../template/starter-app"),
    path.resolve(here, "../../../templates/starter-app"),
  ];

  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }

  throw new Error("Unable to resolve create-trionic-app template directory.");
}

async function resolvePackageVersionMap(): Promise<Record<string, string>> {
  const packageJsonPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../package.json");
  if (!existsSync(packageJsonPath)) {
    return {};
  }

  const pkg = JSON.parse(await fs.readFile(packageJsonPath, "utf8")) as PackageJson;
  const map: Record<string, string> = {};

  collectFrameworkVersions(map, pkg.dependencies);
  collectFrameworkVersions(map, pkg.devDependencies);

  return map;
}

function collectFrameworkVersions(
  output: Record<string, string>,
  dependencies: Record<string, string> | undefined,
): void {
  if (!dependencies) {
    return;
  }

  for (const [name, version] of Object.entries(dependencies)) {
    if (!(name === "trionic" || name.startsWith("@trionic/"))) {
      continue;
    }

    output[name] = version;
  }
}

run().catch((error) => {
  const message = error instanceof Error ? error.stack ?? error.message : String(error);
  console.error(`[create-trionic-app] ${message}`);
  process.exit(1);
});
