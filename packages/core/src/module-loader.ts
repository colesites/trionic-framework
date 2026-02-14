import path from "node:path";
import { pathToFileURL } from "node:url";

export async function importModuleFromProject<T = unknown>(
  projectRoot: string,
  relativePath: string,
  fresh: boolean,
): Promise<T> {
  const filePath = path.join(projectRoot, relativePath);
  const url = `${pathToFileURL(filePath).href}${fresh ? `?t=${Date.now()}` : ""}`;
  return (await import(url)) as T;
}
