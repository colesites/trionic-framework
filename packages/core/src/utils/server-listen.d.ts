import type { Server } from "node:http";
interface ListenOptions {
    host: string;
    preferredPort: number;
    maxAttempts?: number;
    onFallback?: (fromPort: number, toPort: number) => void;
}
export declare function listenWithPortFallback(server: Server, options: ListenOptions): Promise<number>;
export {};
