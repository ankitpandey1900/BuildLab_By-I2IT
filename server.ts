import { createServer } from "node:http";
import { parse } from "node:url";
import nextEnv from "@next/env";
import next from "next";

const { loadEnvConfig } = nextEnv;

if (process.argv.includes("--prod")) {
  (process.env as Record<string, string>).NODE_ENV = "production";
}

// Load .env / .env.local identically to Next.js before bootstrapping
loadEnvConfig(process.cwd());

const dev = process.env.NODE_ENV !== "production";
const hostname = process.env.HOSTNAME || "localhost";
const port = Number.parseInt(process.env.PORT || "3000", 10);

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

async function bootstrap() {
  await app.prepare();
  const upgradeHandler = app.getUpgradeHandler();
  const { initChatSocketServer } = await import("./src/lib/services/chat-socket.service");

  const httpServer = createServer((req, res) => {
    // Allow Socket.IO to handle its own transport polling/upgrade requests
    if (req.url?.startsWith("/socket.io")) {
      return;
    }

    const parsedUrl = parse(req.url || "/", true);
    void handle(req, res, parsedUrl);
  });

  initChatSocketServer(httpServer);

  // Preserve Next.js HMR / dev WebSocket upgrades alongside Socket.IO
  httpServer.on("upgrade", (req, socket, head) => {
    if (req.url?.startsWith("/socket.io")) {
      return;
    }
    void upgradeHandler(req, socket, head);
  });

  httpServer.listen(port, hostname, () => {
    console.info(
      `BuildLab server + Socket.IO ready on http://${hostname}:${port} (${dev ? "dev" : "prod"})`
    );
  });
}

bootstrap().catch((error) => {
  console.error("Failed to start BuildLab server:", error);
  process.exit(1);
});
