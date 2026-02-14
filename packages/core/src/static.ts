import { existsSync } from "node:fs";
import { promises as fs } from "node:fs";
import path from "node:path";

const MIME_TYPES: Record<string, string> = {
  ".avif": "image/avif",
  ".css": "text/css; charset=utf-8",
  ".gif": "image/gif",
  ".html": "text/html; charset=utf-8",
  ".ico": "image/x-icon",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".txt": "text/plain; charset=utf-8",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

export function contentTypeFor(filePath: string): string {
  return MIME_TYPES[path.extname(filePath).toLowerCase()] ?? "application/octet-stream";
}

export async function tryServeStaticFile(root: string, pathname: string): Promise<Response | null> {
  const normalized = pathname.replace(/^\/+/, "");
  const fullPath = path.join(root, normalized);

  if (!fullPath.startsWith(root) || !existsSync(fullPath)) {
    return null;
  }

  const stat = await fs.stat(fullPath);
  if (!stat.isFile()) {
    return null;
  }

  const buffer = await fs.readFile(fullPath);
  return new Response(buffer, {
    status: 200,
    headers: {
      "content-type": contentTypeFor(fullPath),
    },
  });
}

export async function copyDirectory(source: string, destination: string): Promise<void> {
  if (!existsSync(source)) {
    return;
  }

  await fs.mkdir(destination, { recursive: true });
  const entries = await fs.readdir(source, { withFileTypes: true });

  await Promise.all(
    entries.map(async (entry) => {
      const sourcePath = path.join(source, entry.name);
      const destinationPath = path.join(destination, entry.name);

      if (entry.isDirectory()) {
        await copyDirectory(sourcePath, destinationPath);
        return;
      }

      if (entry.isFile()) {
        await fs.copyFile(sourcePath, destinationPath);
      }
    }),
  );
}
