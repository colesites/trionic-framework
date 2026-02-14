import { createServer, type ServerResponse } from "node:http";
import { existsSync, watch } from "node:fs";
import path from "node:path";
import { prepareDevArtifacts } from "./build";
import { toWebRequest, sendWebResponse } from "./http-bridge";
import { createRequestHandler, type ServerState } from "./request-handler";
import { logError, logInfo, printRoutesTable } from "./utils/log";
import { listenWithPortFallback } from "./utils/server-listen";

export async function dev(projectRoot: string): Promise<void> {
  let built = await prepareDevArtifacts(projectRoot);
  let activePort = built.config.server.port;
  let state: ServerState = {
    projectRoot,
    mode: "development",
    config: {
      ...built.config,
      server: {
        ...built.config.server,
        port: activePort,
      },
    },
    manifest: built.manifest,
  };

  printRoutesTable(state.manifest.routes.pages, state.manifest.routes.api);

  const sseClients = new Set<ServerResponse>();
  const requestHandler = createRequestHandler(() => state);

  const server = createServer(async (req, res) => {
    if ((req.url ?? "").startsWith("/_trionic/hmr")) {
      handleSse(req, res, sseClients);
      return;
    }

    try {
      const origin = `http://${req.headers.host ?? `localhost:${activePort}`}`;
      const request = await toWebRequest(req, origin);
      const response = await requestHandler(request);
      await sendWebResponse(res, response);
    } catch (error) {
      const message = error instanceof Error ? error.stack ?? error.message : String(error);
      logError(message);
      res.statusCode = 500;
      res.setHeader("content-type", "text/plain; charset=utf-8");
      res.end("Internal Server Error");
    }
  });

  activePort = await listenWithPortFallback(server, {
    host: state.config.server.host,
    preferredPort: state.config.server.port,
    onFallback: (fromPort, toPort) => {
      logInfo(`Port ${fromPort} is in use, retrying ${toPort}...`);
    },
  });
  state.config.server.port = activePort;
  logInfo(`Dev server listening on http://localhost:${activePort}`);

  const stopWatchers = watchProject(projectRoot, async () => {
    try {
      built = await prepareDevArtifacts(projectRoot);
      state = {
        projectRoot,
        mode: "development",
        config: {
          ...built.config,
          server: {
            ...built.config.server,
            port: activePort,
          },
        },
        manifest: built.manifest,
      };
      printRoutesTable(state.manifest.routes.pages, state.manifest.routes.api);
      broadcastReload(sseClients);
      logInfo("Reloaded after file change");
    } catch (error) {
      const message = error instanceof Error ? error.stack ?? error.message : String(error);
      logError(message);
    }
  });

  process.on("SIGINT", () => {
    stopWatchers();
    sseClients.forEach((client) => client.end());
    server.close(() => process.exit(0));
  });
}

function handleSse(_req: unknown, res: ServerResponse, clients: Set<ServerResponse>): void {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "Access-Control-Allow-Origin": "*",
  });

  res.write("data: connected\n\n");
  clients.add(res);

  res.on("close", () => {
    clients.delete(res);
  });
}

function broadcastReload(clients: Set<ServerResponse>): void {
  for (const client of clients) {
    client.write("data: reload\n\n");
  }
}

function watchProject(projectRoot: string, onChange: () => Promise<void>): () => void {
  const watchTargets = [
    path.join(projectRoot, "app"),
    path.join(projectRoot, "public"),
    path.join(projectRoot, "middleware.ts"),
    path.join(projectRoot, "trionic.config.ts"),
  ].filter((target) => existsSync(target));

  const closers: Array<() => void> = [];
  let timeout: ReturnType<typeof setTimeout> | undefined;

  const schedule = () => {
    if (timeout) {
      clearTimeout(timeout);
    }

    timeout = setTimeout(() => {
      void onChange();
    }, 120);
  };

  for (const target of watchTargets) {
    const watcher = watch(target, { recursive: true }, () => {
      schedule();
    });

    closers.push(() => watcher.close());
  }

  return () => {
    if (timeout) {
      clearTimeout(timeout);
    }

    closers.forEach((close) => close());
  };
}
