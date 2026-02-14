import type { Server } from "node:http";

interface ListenOptions {
  host: string;
  preferredPort: number;
  maxAttempts?: number;
  onFallback?: (fromPort: number, toPort: number) => void;
}

export async function listenWithPortFallback(
  server: Server,
  options: ListenOptions,
): Promise<number> {
  const { host, preferredPort, maxAttempts = 50, onFallback } = options;

  if (preferredPort === 0) {
    await listenOnce(server, 0, host);
    return getBoundPort(server, 0);
  }

  const maxPort = preferredPort + Math.max(0, maxAttempts - 1);

  for (let port = preferredPort; port <= maxPort; port += 1) {
    try {
      await listenOnce(server, port, host);
      return getBoundPort(server, port);
    } catch (error) {
      if (!isAddrInUseError(error)) {
        throw error;
      }

      const nextPort = port + 1;
      if (nextPort > maxPort) {
        break;
      }

      onFallback?.(port, nextPort);
    }
  }

  throw new Error(
    `Unable to bind server on ${host}:${preferredPort}..${maxPort}. All candidate ports are in use.`,
  );
}

function listenOnce(server: Server, port: number, host: string): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const onError = (error: unknown): void => {
      cleanup();
      reject(error);
    };
    const onListening = (): void => {
      cleanup();
      resolve();
    };
    const cleanup = (): void => {
      server.off("error", onError);
      server.off("listening", onListening);
    };

    server.once("error", onError);
    server.once("listening", onListening);
    server.listen(port, host);
  });
}

function getBoundPort(server: Server, fallbackPort: number): number {
  const address = server.address();
  if (!address || typeof address === "string") {
    return fallbackPort;
  }

  return address.port;
}

function isAddrInUseError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "EADDRINUSE"
  );
}
