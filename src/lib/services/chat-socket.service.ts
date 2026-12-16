import type { Server as HttpServer } from "node:http";
import { Server as SocketIOServer, type Socket } from "socket.io";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { ApiError, BadRequestError } from "@/lib/errors";
import { assertRateLimit } from "@/lib/rate-limit";
import {
  authorizeConversationAccess,
  resolveAndAuthorizeConversationTarget,
} from "@/lib/services/chat-authorization.service";
import { openOrCreateScopedConversation } from "@/lib/services/chat-conversation.service";
import {
  authorizeAndPrepareMessage,
  isTransientPersistenceError,
  markConversationMessagesRead,
  persistPreparedChatMessage,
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
  __buildlabOnlineUsers?: Map<string, Set<string>>;
};

function getOnlineUsersMap(): Map<string, Set<string>> {
  if (!globalForSocket.__buildlabOnlineUsers) {
    globalForSocket.__buildlabOnlineUsers = new Map<string, Set<string>>();
  }
  return globalForSocket.__buildlabOnlineUsers;
}

export function getOnlineUserIds(): Set<string> {
  const map = getOnlineUsersMap();
  const active = new Set<string>();
  for (const [userId, sockets] of map.entries()) {
    if (sockets.size > 0) {
      active.add(userId);
    }
  }
  return active;
}

export function isUserOnline(userId: string): boolean {
  const sockets = getOnlineUsersMap().get(userId);
  return Boolean(sockets && sockets.size > 0);
}

function getRoomName(conversationId: string): string {
  return `conversation:${conversationId}`;
}

function getUserRoomName(userId: string): string {
  return `user:${userId}`;
}

async function broadcastPresenceToPeers(
  io: SocketIOServer,
  userId: string,
  isOnline: boolean
): Promise<void> {
  const onlineMap = getOnlineUsersMap();
  try {
    const conversations = await prisma.conversation.findMany({
      where: {
        OR: [{ mentorId: userId }, { menteeId: userId }],
      },
      select: {
        mentorId: true,
        menteeId: true,
      },
    });

    const peerRooms = new Set<string>();
    for (const conv of conversations) {
      const peerId = conv.mentorId === userId ? conv.menteeId : conv.mentorId;
      if (peerId !== userId && onlineMap.has(peerId)) {
        peerRooms.add(getUserRoomName(peerId));
      }
    }

    if (peerRooms.size > 0) {
      io.to(Array.from(peerRooms)).emit("user:presence", { userId, isOnline });
    }
  } catch (error) {
    console.error("Failed to broadcast scoped presence:", error);
  }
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

function extractClientMessageId(payload: unknown): string | undefined {
  if (
    payload &&
    typeof payload === "object" &&
    "clientMessageId" in payload &&
    typeof (payload as { clientMessageId?: unknown }).clientMessageId === "string"
  ) {
    return (payload as { clientMessageId: string }).clientMessageId;
  }
  return undefined;
}

function emitSocketFailure(
  socket: Socket,
  error: unknown,
  ack?: SocketAck,
  clientMessageId?: string
): void {
  const formatted = formatSocketError(error);
  socket.emit("message:error", {
    message: formatted.message,
    statusCode: formatted.statusCode,
    ...(clientMessageId ? { clientMessageId } : {}),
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

    const target = await resolveAndAuthorizeConversationTarget(
      user.id,
      parsed.data
    );
    const conversation = await openOrCreateScopedConversation(target, {
      skipEligibilityCheck: true,
    });

    await socket.join(getRoomName(conversation.id));

    const readyPayload = {
      conversationId: conversation.id,
      scope: conversation.scope,
      projectId: conversation.projectId,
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

export interface OptimisticSendDeps {
  authorizeAndPrepare?: typeof authorizeAndPrepareMessage;
  persistMessage?: typeof persistPreparedChatMessage;
}

export async function processOptimisticMessageSend(
  io: SocketIOServer,
  socket: Socket,
  payload: unknown,
  ack?: SocketAck,
  deps?: OptimisticSendDeps
): Promise<void> {
  const tStart = performance.now();
  const clientMessageIdFromPayload = extractClientMessageId(payload);

  try {
    const user = getSocketUser(socket);
    const authorizeFn = deps?.authorizeAndPrepare ?? authorizeAndPrepareMessage;
    const persistFn = deps?.persistMessage ?? persistPreparedChatMessage;

    // 1. Validate & authorize server-side BEFORE broadcasting
    const prepared = await authorizeFn(user.id, payload);
    const room = getRoomName(prepared.conversationId);
    await socket.join(room);

    // 2. Broadcast provisional message immediately without waiting for DB persistence
    const tBroadcastStart = performance.now();
    const targets = [
      room,
      getUserRoomName(prepared.recipientId),
      getUserRoomName(user.id),
    ];
    const provisionalBroadcast = {
      clientMessageId: prepared.clientMessageId,
      pending: true as const,
      status: "sending" as const,
      message: prepared.provisionalMessage,
    };

    io.to(targets).emit("message:new-message", provisionalBroadcast);
    const broadcastMs =
      Math.round((performance.now() - tBroadcastStart) * 100) / 100;

    // 3. Acknowledge initial acceptance (not yet persisted)
    if (typeof ack === "function") {
      ack({
        ok: true,
        data: {
          accepted: true,
          persisted: false,
          clientMessageId: prepared.clientMessageId,
          message: prepared.provisionalMessage,
          timings: {
            authMs: prepared.authMs,
            broadcastMs,
          },
        },
      });
    }

    // 4. Persist asynchronously in PostgreSQL; emit canonical confirmation or failure
    void (async () => {
      try {
        const persisted = await persistFn(prepared);
        const totalPersistenceMs =
          Math.round((performance.now() - tStart) * 100) / 100;

        io.to([
          room,
          getUserRoomName(prepared.recipientId),
          getUserRoomName(user.id),
        ]).emit("message:persisted", {
          clientMessageId: prepared.clientMessageId,
          message: persisted.message,
          wasDuplicate: persisted.wasDuplicate,
          timings: {
            persistMs: persisted.persistMs,
            totalPersistenceMs,
          },
        });
      } catch (persistError) {
        console.error("Async chat message persistence failed:", {
          conversationId: prepared.conversationId,
          senderId: user.id,
          clientMessageId: prepared.clientMessageId,
          error:
            persistError instanceof Error
              ? persistError.message
              : String(persistError),
        });

        const retryable = isTransientPersistenceError(persistError);
        io.to(getUserRoomName(user.id)).emit("message:persistence-failed", {
          clientMessageId: prepared.clientMessageId,
          conversationId: prepared.conversationId,
          retryable,
          message: retryable
            ? "Message could not be saved"
            : persistError instanceof ApiError
            ? persistError.message
            : "Message could not be saved",
        });
      }
    })();
  } catch (error) {
    emitSocketFailure(socket, error, ack, clientMessageIdFromPayload);
  }
}

async function handleMessageSend(
  io: SocketIOServer,
  socket: Socket,
  payload: unknown,
  ack?: SocketAck
): Promise<void> {
  await processOptimisticMessageSend(io, socket, payload, ack);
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
    const room = getRoomName(conversationId);
    if (!socket.rooms.has(room)) {
      await authorizeConversationAccess(conversationId, user.id);
      await socket.join(room);
    }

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
    destroyUpgrade: false,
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
    const user = getSocketUser(socket);
    void socket.join(getUserRoomName(user.id));

    const onlineMap = getOnlineUsersMap();
    const userSockets = onlineMap.get(user.id) ?? new Set<string>();
    const wasOffline = userSockets.size === 0;
    userSockets.add(socket.id);
    onlineMap.set(user.id, userSockets);

    if (wasOffline) {
      void broadcastPresenceToPeers(io, user.id, true);
    }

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

    socket.on("disconnect", () => {
      const sockets = onlineMap.get(user.id);
      if (!sockets) return;
      sockets.delete(socket.id);
      if (sockets.size === 0) {
        onlineMap.delete(user.id);
        void broadcastPresenceToPeers(io, user.id, false);
      }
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
