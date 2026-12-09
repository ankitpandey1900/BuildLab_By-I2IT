import type { Server as HttpServer } from "node:http";
import { Server as SocketIOServer, type Socket } from "socket.io";
import { auth } from "@/lib/auth";
import { ApiError, BadRequestError } from "@/lib/errors";
import { assertRateLimit } from "@/lib/rate-limit";
import {
  authorizeConversationAccess,
  resolveAndAuthorizePair,
} from "@/lib/services/chat-authorization.service";
import { openOrCreateConversation } from "@/lib/services/chat-conversation.service";
import {
  markConversationMessagesRead,
  sendChatMessage,
} from "@/lib/services/chat-message.service";
import {
  AuthenticatedSocketUser,
  conversationOpenSchema,
  typingIndicatorSchema,
} from "@/lib/services/chat-types";

type SocketAck<T = Record<string, unknown>> = (
  response: { ok: true; data?: T } | { ok: false; error: string; statusCode?: number }
) => void;

const globalForSocket = globalThis as unknown as {
  __buildlabSocketIo?: SocketIOServer;
  __buildlabHttpServer?: HttpServer;
};

function getRoomName(conversationId: string): string {
  return `conversation:${conversationId}`;
}

function formatSocketError(error: unknown): { message: string; statusCode: number } {
  if (error instanceof ApiError) {
    return { message: error.message, statusCode: error.statusCode };
  }
  if (error instanceof Error && error.message) {
    return { message: error.message, statusCode: 400 };
  }
  return { message: "Unexpected chat server error.", statusCode: 500 };
}

function buildHandshakeHeaders(socket: Socket): Headers {
  const result = new Headers();
  for (const [key, value] of Object.entries(socket.handshake.headers)) {
    if (typeof value === "string") {
      result.set(key, value);
    } else if (Array.isArray(value)) {
      result.set(key, value.join(", "));
    }
  }

  const token = socket.handshake.auth?.token;
  if (typeof token === "string" && token.trim() && !result.has("authorization")) {
    result.set("authorization", `Bearer ${token.trim()}`);
  }

  return result;
}

function getSocketUser(socket: Socket): AuthenticatedSocketUser {
  const user = socket.data?.user as AuthenticatedSocketUser | undefined;
  if (!user?.id) {
    throw new Error("Unauthorized socket connection.");
  }
  return user;
}

function emitSocketFailure(
  socket: Socket,
  error: unknown,
  ack?: SocketAck
): void {
  const formatted = formatSocketError(error);
  socket.emit("message:error", {
    message: formatted.message,
    statusCode: formatted.statusCode,
  });
  if (typeof ack === "function") {
    ack({
      ok: false,
      error: formatted.message,
      statusCode: formatted.statusCode,
    });
  }
}

async function handleConversationOpen(
  socket: Socket,
  payload: unknown,
  ack?: SocketAck
): Promise<void> {
  try {
    const user = getSocketUser(socket);
    const parsed = conversationOpenSchema.safeParse(payload);
    if (!parsed.success) {
      throw new BadRequestError(
        parsed.error.issues[0]?.message || "Invalid conversation:open payload."
      );
    }

    const { menteeId, mentorId } = await resolveAndAuthorizePair(user.id, parsed.data);
    const conversation = await openOrCreateConversation(menteeId, mentorId);

    await socket.join(getRoomName(conversation.id));

    const readyPayload = {
      conversationId: conversation.id,
      mentorId: conversation.mentorId,
      menteeId: conversation.menteeId,
      lastMessageAt: conversation.lastMessageAt
        ? conversation.lastMessageAt.toISOString()
        : null,
    };

    socket.emit("conversation:ready", readyPayload);
    if (typeof ack === "function") {
      ack({ ok: true, data: readyPayload });
    }
  } catch (error) {
    emitSocketFailure(socket, error, ack);
  }
}

async function handleMessageSend(
  io: SocketIOServer,
  socket: Socket,
  payload: unknown,
  ack?: SocketAck
): Promise<void> {
  try {
    const user = getSocketUser(socket);
    const result = await sendChatMessage(user.id, payload);

    const room = getRoomName(result.conversationId);
    await socket.join(room);

    // Broadcast strictly after DB commit
    io.to(room).emit("message:received", result.message);

    if (typeof ack === "function") {
      ack({ ok: true, data: { message: result.message } });
    }
  } catch (error) {
    emitSocketFailure(socket, error, ack);
  }
}

async function handleMessageRead(
  io: SocketIOServer,
  socket: Socket,
  payload: unknown,
  ack?: SocketAck
): Promise<void> {
  try {
    const user = getSocketUser(socket);
    const receipt = await markConversationMessagesRead(user.id, payload);

    const room = getRoomName(receipt.conversationId);
    await socket.join(room);

    io.to(room).emit("message:read", receipt);

    if (typeof ack === "function") {
      ack({ ok: true, data: { ...receipt } });
    }
  } catch (error) {
    emitSocketFailure(socket, error, ack);
  }
}

async function handleTypingIndicator(
  socket: Socket,
  payload: unknown,
  isTyping: boolean
): Promise<void> {
  try {
    const user = getSocketUser(socket);
    const parsed = typingIndicatorSchema.safeParse(payload);
    if (!parsed.success) {
      throw new BadRequestError(
        parsed.error.issues[0]?.message || "Invalid typing indicator payload."
      );
    }

    assertRateLimit(`chat:typing:${user.id}`, 60, 60 * 1000);

    const { conversationId } = parsed.data;
    await authorizeConversationAccess(conversationId, user.id);

    const room = getRoomName(conversationId);
    await socket.join(room);

    // Ephemeral typing event: never persisted to PostgreSQL
    socket.to(room).emit("user:typing", {
      conversationId,
      userId: user.id,
      name: user.name,
      isTyping,
    });
  } catch (error) {
    emitSocketFailure(socket, error);
  }
}

/**
 * Attaches and configures the Socket.IO server on the Node HTTP server.
 */
export function initChatSocketServer(httpServer: HttpServer): SocketIOServer {
  if (
    globalForSocket.__buildlabSocketIo &&
    globalForSocket.__buildlabHttpServer === httpServer
  ) {
    return globalForSocket.__buildlabSocketIo;
  }

  const io = new SocketIOServer(httpServer, {
    path: "/socket.io",
    cors: {
      origin: process.env.BETTER_AUTH_URL || true,
      credentials: true,
    },
  });

  // Handshake authentication middleware using existing Better-Auth session
  io.use(async (socket, next) => {
    try {
      const reqHeaders = buildHandshakeHeaders(socket);
      const session = await auth.api.getSession({ headers: reqHeaders });
      if (!session?.user?.id) {
        next(new Error("Unauthorized: Authentication required."));
        return;
      }

      socket.data.user = {
        id: session.user.id,
        name: session.user.name,
        image: session.user.image ?? null,
      } satisfies AuthenticatedSocketUser;

      next();
    } catch (error) {
      console.error("Socket.IO handshake authentication failed:", error);
      next(new Error("Unauthorized: Session verification failed."));
    }
  });

  io.on("connection", (socket) => {
    socket.on("conversation:open", (payload, ack) => {
      void handleConversationOpen(socket, payload, ack);
    });

    socket.on("message:send", (payload, ack) => {
      void handleMessageSend(io, socket, payload, ack);
    });

    socket.on("message:read", (payload, ack) => {
      void handleMessageRead(io, socket, payload, ack);
    });

    socket.on("typing:start", (payload) => {
      void handleTypingIndicator(socket, payload, true);
    });

    socket.on("typing:stop", (payload) => {
      void handleTypingIndicator(socket, payload, false);
    });
  });

  globalForSocket.__buildlabSocketIo = io;
  globalForSocket.__buildlabHttpServer = httpServer;

  httpServer.once("close", () => {
    if (globalForSocket.__buildlabHttpServer === httpServer) {
      globalForSocket.__buildlabSocketIo = undefined;
      globalForSocket.__buildlabHttpServer = undefined;
    }
  });

  return io;
}

export function getChatSocketServer(): SocketIOServer | undefined {
  return globalForSocket.__buildlabSocketIo;
}
