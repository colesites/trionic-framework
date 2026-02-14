import { createServer } from "node:http";
import path from "node:path";
import { existsSync } from "node:fs";
import { loadConfig } from "./config";
import { toWebRequest, sendWebResponse } from "./http-bridge";
import { readManifest } from "./manifest";
import { createRequestHandler, type ServerState } from "./request-handler";
import { logInfo, logError, printRoutesTable } from "./utils/log";
import { listenWithPortFallback } from "./utils/server-listen";

export async function start(projectRoot: string): Promise<void> {
  const manifestPath = path.join(projectRoot, ".trionic", "manifest.json");
  if (!existsSync(manifestPath)) {
    throw new Error("Missing .trionic/manifest.json. Run `trionic build` first.");
  }

  const { config } = await loadConfig(projectRoot, false);
  const manifest = await readManifest(projectRoot);
  let activePort = config.server.port;

  const state: ServerState = {
    projectRoot,
    mode: "production",
    config: {
      ...config,
      server: {
        ...config.server,
        port: activePort,
      },
    },
    manifest,
  };

  printRoutesTable(state.manifest.routes.pages, state.manifest.routes.api);

  const requestHandler = createRequestHandler(() => state);
  const server = createServer(async (req, res) => {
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
  logInfo(`Production server listening on http://localhost:${activePort}`);
}
