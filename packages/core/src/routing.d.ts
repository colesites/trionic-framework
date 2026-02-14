import type { RouteRecord, RouteScanResult } from "./types";
export declare function scanRoutes(projectRoot: string): Promise<RouteScanResult>;
export declare function matchRoute(routes: RouteRecord[], pathname: string): {
    route: RouteRecord;
    params: Record<string, string>;
} | null;
