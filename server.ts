import { createServer } from "node:http";
import next from "next";
import { parse } from "node:url";

// Ensure .env is loaded before importing server modules in custom server mode
if (typeof process.loadEnvFile === "function") {
  try {
    process.loadEnvFile(".env");
  } catch {
    // Ignore if .env is absent and env vars are provided externally
  }
}

const { initChatSocketServer } = await import("./src/lib/services/chat-socket.service");

const dev = process.env.NODE_ENV !== "production";
const hostname = process.env.HOSTNAME || "localhost";
const port = Number.parseInt(process.env.PORT || "3000", 10);

const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

async function bootstrap() {
  await app.prepare();

  const httpServer = createServer((req, res) => {
    // Allow Socket.IO to handle its own transport polling/upgrade requests
    if (req.url?.startsWith("/socket.io")) {
      return;
    }

    const parsedUrl = parse(req.url || "/", true);
    void handle(req, res, parsedUrl);
  });

  initChatSocketServer(httpServer);

  httpServer.listen(port, hostname, () => {
    console.info(`BuildLab server + Socket.IO ready on http://${hostname}:${port}`);
  });
}

bootstrap().catch((error) => {
  console.error("Failed to start BuildLab server:", error);
  process.exit(1);
});
