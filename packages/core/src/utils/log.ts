import type { RouteRecord } from "../types";

export function logInfo(message: string): void {
  console.log(`[trionic] ${message}`);
}

export function logError(message: string): void {
  console.error(`[trionic:error] ${message}`);
}

export function printRoutesTable(pages: RouteRecord[], api: RouteRecord[]): void {
  const rows = [
    ...pages.map((route) => ({
      type: "page",
      route: route.routePath,
      file: route.file,
    })),
    ...api.map((route) => ({
      type: "api",
      route: route.routePath,
      file: route.file,
    })),
  ];

  if (rows.length === 0) {
    logInfo("No routes found.");
    return;
  }

  console.log("\nTrionic routes");
  console.table(rows);
}
