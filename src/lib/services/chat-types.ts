import { z } from "zod";

export const ALLOWED_CHAT_MESSAGE_TYPES = ["TEXT"] as const;

export const CHAT_SCOPES = [
  "MENTEE_MENTOR",
  "PROJECT_MENTOR",
  "PROJECT_OWNER",
] as const;

export type ChatScope = (typeof CHAT_SCOPES)[number];

export const OPEN_TASK_STATUSES = ["open", "in_progress"] as const;

export const conversationOpenSchema = z
  .object({
    scope: z.enum(CHAT_SCOPES).optional(),
    projectId: z.string().trim().min(1, "projectId must not be empty.").optional(),
    targetUserId: z
      .string()
      .trim()
      .min(1, "targetUserId must not be empty.")
      .optional(),
    mentorId: z.string().trim().min(1, "mentorId must not be empty.").optional(),
    menteeId: z.string().trim().min(1, "menteeId must not be empty.").optional(),
  })
  .refine(
    (data) =>
      Boolean(
        data.mentorId ||
          data.menteeId ||
          (data.projectId && data.targetUserId)
      ),
    {
      message: "Either mentorId, menteeId, or projectId and targetUserId are required.",
    }
  );

export const sendMessageSchema = z.object({
  conversationId: z.string().trim().min(1, "conversationId is required."),
  clientMessageId: z.string().trim().min(1).max(128).optional(),
  content: z
    .string()
    .trim()
    .min(1, "Message content cannot be empty.")
    .max(2000, "Message content must not exceed 2000 characters."),
  type: z.enum(ALLOWED_CHAT_MESSAGE_TYPES).default("TEXT"),
  projectId: z.string().trim().min(1).nullable().optional(),
  taskId: z.string().trim().min(1).nullable().optional(),
});

export const readReceiptSchema = z.object({
  conversationId: z.string().trim().min(1, "conversationId is required."),
  messageIds: z.array(z.string().trim().min(1)).max(100).optional(),
});

export const typingIndicatorSchema = z.object({
  conversationId: z.string().trim().min(1, "conversationId is required."),
});

export const messageHistoryQuerySchema = z.object({
  cursor: z.string().trim().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export interface ChatUserSummary {
  id: string;
  name: string;
  image: string | null;
}

export type ChatMessageStatus = "sending" | "sent" | "failed";

export interface ChatMessageDTO {
  id: string;
  clientMessageId?: string | null;
  conversationId?: string;
  senderId: string;
  content: string;
  type: string;
  projectId: string | null;
  taskId: string | null;
  readAt?: string | null;
  createdAt: string;
  status?: ChatMessageStatus;
  pending?: boolean;
  delivered?: boolean;
  failed?: boolean;
  retryable?: boolean;
  errorMessage?: string;
}

export interface OptimisticNewMessageEvent {
  clientMessageId: string;
  pending: true;
  status: "sending";
  message: ChatMessageDTO;
  timings?: {
    authMs: number;
    broadcastMs: number;
    serverSentAtMs: number;
  };
}

export interface MessagePersistedEvent {
  clientMessageId: string;
  message: ChatMessageDTO;
  wasDuplicate?: boolean;
  timings?: {
    persistMs: number;
    totalPersistenceMs: number;
  };
}

export interface MessagePersistenceFailedEvent {
  clientMessageId: string;
  conversationId: string;
  retryable: boolean;
  message: string;
}

export interface ChatConversationSummaryDTO {
  id: string;
  scope?: ChatScope;
  projectId?: string | null;
  lastMessageAt: string | null;
}

export interface ChatMentorTabDTO {
  id: string;
  name: string;
  image: string | null;
  isOnline?: boolean;
  unreadCount?: number;
  conversation: ChatConversationSummaryDTO | null;
  messages: ChatMessageDTO[];
}

export interface ChatSidebarTaskDTO {
  id: string;
  title: string;
  description: string;
  status: string;
  projectId: string;
  assignee: ChatUserSummary | null;
  mentor: ChatUserSummary | null;
}

export interface ChatSidebarProjectDTO {
  id: string;
  name: string;
  tasks: ChatSidebarTaskDTO[];
}

export interface ChatParticipantConversationDTO {
  id: string; // counterpart user ID
  name: string;
  image: string | null;
  roleLabel: string;
  scope: ChatScope;
  projectId: string | null;
  projectName: string | null;
  isOnline: boolean;
  unreadCount: number;
  conversation: ChatConversationSummaryDTO | null;
  messages: ChatMessageDTO[];
  assignedTasks?: Array<{
    id: string;
    title: string;
    status: string;
    isSharedWithCaller: boolean;
  }>;
}

export interface ChatOwnerProjectDTO {
  id: string;
  name: string;
  slug: string;
  members: ChatParticipantConversationDTO[];
  tasks?: ChatSidebarTaskDTO[];
}

export interface ChatMentorProjectDTO {
  id: string;
  name: string;
  slug: string;
  assignees: ChatParticipantConversationDTO[];
  tasks: ChatSidebarTaskDTO[];
}

export interface InitialChatDataDTO {
  currentUser: ChatUserSummary;
  selectedMentorId: string | null;
  mentors: ChatMentorTabDTO[];
  projects: ChatSidebarProjectDTO[];
  ownerProjects: ChatOwnerProjectDTO[];
  mentorProjects: ChatMentorProjectDTO[];
  directConversations: ChatParticipantConversationDTO[];
}

export interface AuthenticatedSocketUser {
  id: string;
  name: string;
  image: string | null;
}
