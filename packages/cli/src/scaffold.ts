import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SKIP_ENTRIES = new Set([
  "node_modules",
  ".trionic",
  ".nexora",
  ".tmp-page-check",
  "dist",
  "bun.lock",
  "bun.lockb",
  ".DS_Store",
]);

type PackageSections = "dependencies" | "devDependencies" | "peerDependencies";

type PackageJson = {
  name?: string;
  version?: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
};

export interface CreateProjectOptions {
  install?: boolean;
  templateDir?: string;
  packageVersionMap?: Record<string, string>;
}

export interface CreateProjectResult {
  targetDir: string;
  packageName: string;
  requestedName: string;
  usedCurrentDirectory: boolean;
}

export async function createNewProject(
  projectNameInput: string,
  cwd: string,
  options: CreateProjectOptions = {},
): Promise<CreateProjectResult> {
  const { requestedName, targetDir, usedCurrentDirectory } = resolveTarget(projectNameInput, cwd);

  await ensureTargetDirectoryIsUsable(targetDir);

  const templateDir = options.templateDir ?? (await resolveTemplateDir());
  await copyDirectory(templateDir, targetDir);

  const { defaultVersion, packageVersionMap } = await resolveWorkspaceVersionContext(options.packageVersionMap);
  const packageName = await rewriteTemplatePackageJson(
    targetDir,
    requestedName,
    packageVersionMap,
    defaultVersion,
    usedCurrentDirectory,
  );

  if (options.install) {
    await runCommand("bun", ["install"], targetDir);
  }

  return {
    targetDir,
    packageName,
    requestedName,
    usedCurrentDirectory,
  };
}

export async function resolveTemplateDir(): Promise<string> {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    path.resolve(here, "../../../templates/starter-app"),
    path.resolve(here, "../template/starter-app"),
  ];

  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      return candidate;
    }
  }

  throw new Error("Unable to resolve starter template directory.");
}

function resolveTarget(projectNameInput: string, cwd: string): {
  requestedName: string;
  targetDir: string;
  usedCurrentDirectory: boolean;
} {
  const rawName = projectNameInput.trim();
  if (!rawName) {
    throw new Error("Project name is required.");
  }

  const usedCurrentDirectory = rawName === "." || rawName === "./";
  const requestedName = usedCurrentDirectory ? "./" : rawName;
  const targetDir = path.resolve(cwd, usedCurrentDirectory ? "." : rawName);

  return { requestedName, targetDir, usedCurrentDirectory };
}

async function ensureTargetDirectoryIsUsable(targetDir: string): Promise<void> {
  if (!existsSync(targetDir)) {
    return;
  }

  const entries = await fs.readdir(targetDir);
  if (entries.length > 0) {
    throw new Error(`Target directory already exists and is not empty: ${targetDir}`);
  }
}

async function rewriteTemplatePackageJson(
  targetDir: string,
  requestedName: string,
  packageVersionMap: Record<string, string>,
  defaultVersion: string,
  usedCurrentDirectory: boolean,
): Promise<string> {
  const packageJsonPath = path.join(targetDir, "package.json");
  if (!existsSync(packageJsonPath)) {
    return toPackageName(usedCurrentDirectory ? path.basename(targetDir) : path.basename(requestedName));
  }

  const current = JSON.parse(await fs.readFile(packageJsonPath, "utf8")) as PackageJson;
  const packageName = toPackageName(usedCurrentDirectory ? path.basename(targetDir) : path.basename(requestedName));

  current.name = packageName;
  replaceWorkspaceVersions(current, packageVersionMap, defaultVersion);

  await fs.writeFile(packageJsonPath, `${JSON.stringify(current, null, 2)}\n`, "utf8");

  return packageName;
}

function replaceWorkspaceVersions(
  packageJson: PackageJson,
  packageVersionMap: Record<string, string>,
  defaultVersion: string,
): void {
  const sections: PackageSections[] = ["dependencies", "devDependencies", "peerDependencies"];

  for (const section of sections) {
    const deps = packageJson[section];
    if (!deps) {
      continue;
    }

    for (const [name, version] of Object.entries(deps)) {
      if (version !== "workspace:*" && version !== "0.0.0-trionic-workspace") {
        continue;
      }

      const mappedVersion = packageVersionMap[name];
      if (mappedVersion) {
        deps[name] = mappedVersion;
        continue;
      }

      if (name === "trionic" || name.startsWith("@trionic/")) {
        deps[name] = `^${defaultVersion}`;
      }
    }
  }
}

function toPackageName(name: string): string {
  const normalized = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return normalized || "trionic-app";
}

async function copyDirectory(source: string, destination: string): Promise<void> {
  await fs.mkdir(destination, { recursive: true });
  const entries = await fs.readdir(source, { withFileTypes: true });

  for (const entry of entries) {
    if (SKIP_ENTRIES.has(entry.name)) {
      continue;
    }

    const sourcePath = path.join(source, entry.name);
    const destinationPath = path.join(destination, entry.name);

    if (entry.isDirectory()) {
      await copyDirectory(sourcePath, destinationPath);
      continue;
    }

    if (entry.isFile()) {
      await fs.copyFile(sourcePath, destinationPath);
    }
  }
}

async function resolveWorkspaceVersionContext(
  providedMap?: Record<string, string>,
): Promise<{ defaultVersion: string; packageVersionMap: Record<string, string> }> {
  const packageJsonPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../package.json");

  const packageVersionMap = { ...(providedMap ?? {}) };
  let defaultVersion = "0.1.0";

  if (existsSync(packageJsonPath)) {
    const pkg = JSON.parse(await fs.readFile(packageJsonPath, "utf8")) as PackageJson;
    if (pkg.version) {
      defaultVersion = pkg.version;
    }

    if (pkg.name && pkg.version && !packageVersionMap[pkg.name]) {
      packageVersionMap[pkg.name] = `^${pkg.version}`;
    }

    collectWorkspacePackageVersions(packageVersionMap, pkg.dependencies);
    collectWorkspacePackageVersions(packageVersionMap, pkg.devDependencies);
    collectWorkspacePackageVersions(packageVersionMap, pkg.peerDependencies);
  }

  return { defaultVersion, packageVersionMap };
}

function collectWorkspacePackageVersions(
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

    if (!version || version === "workspace:*") {
      continue;
    }

    if (!output[name]) {
      output[name] = version;
    }
  }
}

function runCommand(command: string, args: string[], cwd: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      stdio: "inherit",
      shell: process.platform === "win32",
    });

    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) {
        resolve();
        return;
      }

      reject(new Error(`Command failed: ${command} ${args.join(" ")} (exit ${code ?? "unknown"})`));
    });
  });
}
