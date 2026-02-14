export declare function contentTypeFor(filePath: string): string;
export declare function tryServeStaticFile(root: string, pathname: string): Promise<Response | null>;
export declare function copyDirectory(source: string, destination: string): Promise<void>;
