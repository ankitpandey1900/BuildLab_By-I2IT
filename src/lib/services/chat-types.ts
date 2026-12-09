import { z } from "zod";

export const ALLOWED_CHAT_MESSAGE_TYPES = ["TEXT"] as const;

export const conversationOpenSchema = z
  .object({
    mentorId: z.string().trim().min(1, "mentorId must not be empty.").optional(),
    menteeId: z.string().trim().min(1, "menteeId must not be empty.").optional(),
  })
  .refine((data) => Boolean(data.mentorId || data.menteeId), {
    message: "Either mentorId or menteeId is required.",
  });

export const sendMessageSchema = z.object({
  conversationId: z.string().trim().min(1, "conversationId is required."),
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

export interface ChatMessageDTO {
  id: string;
  conversationId?: string;
  senderId: string;
  content: string;
  type: string;
  projectId: string | null;
  taskId: string | null;
  readAt?: string | null;
  createdAt: string;
}

export interface ChatConversationSummaryDTO {
  id: string;
  lastMessageAt: string | null;
}

export interface ChatMentorTabDTO {
  id: string;
  name: string;
  image: string | null;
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
  mentor: ChatUserSummary;
}

export interface ChatSidebarProjectDTO {
  id: string;
  name: string;
  tasks: ChatSidebarTaskDTO[];
}

export interface InitialChatDataDTO {
  currentUser: ChatUserSummary;
  selectedMentorId: string | null;
  mentors: ChatMentorTabDTO[];
  projects: ChatSidebarProjectDTO[];
}

export interface AuthenticatedSocketUser {
  id: string;
  name: string;
  image: string | null;
}
