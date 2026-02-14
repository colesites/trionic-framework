import { promises as fs } from "node:fs";
import path from "node:path";
import type { TrionicManifest } from "./types";

export async function writeManifest(projectRoot: string, manifest: TrionicManifest): Promise<void> {
  const manifestPath = path.join(projectRoot, ".trionic", "manifest.json");
  await fs.mkdir(path.dirname(manifestPath), { recursive: true });
  await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2), "utf8");
}

export async function readManifest(projectRoot: string): Promise<TrionicManifest> {
  const manifestPath = path.join(projectRoot, ".trionic", "manifest.json");
  const content = await fs.readFile(manifestPath, "utf8");
  return JSON.parse(content) as TrionicManifest;
}
