# BuildLab Chat System Architecture

This document explains how BuildLab's real-time chat system works end-to-end—covering permissions, database models, optimistic message delivery, offline/retry recovery, and the UI layout—using clear diagrams tied directly to the codebase.

---

## 1. High-Level Overview

BuildLab runs a **single custom Node HTTP server** ([server.ts](../../server.ts)) that hosts both:
- **Next.js App Router** (`/chat` page and `/api/chat/*` REST routes), and
- **Socket.IO** (`/socket.io` WebSocket transport) for real-time messaging, read receipts, typing indicators, and online presence.

Every browser client opens **one persistent Socket.IO connection** shared across all open contact tabs, backed by PostgreSQL (via Prisma) for persistence and **IndexedDB + localStorage** on the client for instant UI rendering and retry durability.

```mermaid
flowchart LR
    subgraph Client ["Browser Client"]
        UI["Chat UI (MenteeChatWorkspace, Tabs, Sidebar, Messages)"]
        Hook["useMenteeChat Hook"]
        IDB["IndexedDB Pending Queue (chat-pending-store.ts)"]
        Cache["localStorage Cache (Latest 20 msgs)"]
    end

    subgraph Server ["Custom Node Server (server.ts)"]
        NextAPI["Next.js REST APIs (/api/chat/*)"]
        SocketIO["Socket.IO Server (chat-socket.service.ts)"]
        Auth["Better Auth Session Verification"]
        ChatSvc["Chat Services (auth, query, conversation, message)"]
    end

    subgraph Database ["Supabase PostgreSQL"]
        PG["Conversation, ChatMessage, ProjectTask, ProjectMember"]
    end

    UI --> Hook
    Hook --> IDB
    Hook --> Cache
    Hook -->|"HTTP GET / POST fallback"| NextAPI
    Hook <-->|"WebSocket (/socket.io)"| SocketIO
    NextAPI --> Auth
    SocketIO --> Auth
    NextAPI --> ChatSvc
    SocketIO --> ChatSvc
    ChatSvc --> PG
```

---

## 2. Database Schema & Scopes

There is no separate mentorship table. Chat relationships are derived dynamically from projects, memberships, and assigned tasks (`ProjectTask.assigneeId` and `ProjectTask.mentorId`).

```mermaid
erDiagram
    User ||--o{ Conversation : "participates as mentor or mentee"
    Project ||--o{ Conversation : "optional project scope"
    Conversation ||--o{ ChatMessage : "contains"
    User ||--o{ ChatMessage : "sends"
    Project ||--o{ ChatMessage : "optional context"
    ProjectTask ||--o{ ChatMessage : "optional task context"

    Conversation {
        string id PK
        string scope "MENTEE_MENTOR | PROJECT_MENTOR | PROJECT_OWNER"
        string scopeKey UK
        string projectId FK "nullable for MENTEE_MENTOR"
        string mentorId FK
        string menteeId FK
        datetime lastMessageAt
    }

    ChatMessage {
        string id PK
        string conversationId FK
        string senderId FK
        string clientMessageId "client UUID for idempotency"
        string content
        string type "TEXT"
        string projectId FK "nullable"
        string taskId FK "nullable"
        datetime readAt
        datetime createdAt
    }
```

### Key Schema Rules
1. **Three Scopes (`Conversation.scope`)**:
   - `MENTEE_MENTOR` (`projectId = null`): One shared thread across all open tasks shared between a mentee and mentor.
   - `PROJECT_OWNER` (`projectId != null`): Project owner chatting with any member of that unarchived project.
   - `PROJECT_MENTOR` (`projectId != null`): A mentor with an open task in a project chatting with any task assignee in that project.
2. **Idempotent Message Key**:
   - `ChatMessage` has `@@unique([senderId, clientMessageId])` so network retries or reconnections using the same `clientMessageId` never create duplicate database rows.
3. **Contextual vs. General Messages**:
   - Messages store optional `(projectId, taskId)` tags. General messages leave both `null` while still enforcing conversation eligibility.

---

## 3. Authorization Rules (Always Checked Server-Side)

Before any conversation can be opened, fetched, or broadcasted into, `chat-authorization.service.ts` and `chat-message.service.ts` validate live PostgreSQL state:

```mermaid
flowchart TD
    Req["Incoming Request or Socket Event"] --> Auth["Verify Better Auth Session"]
    Auth --> Scope{"Conversation Scope?"}

    Scope -->|"PROJECT_OWNER"| OwnerCheck["Project unarchived, caller or peer owns project, other user is ProjectMember"]
    Scope -->|"PROJECT_MENTOR"| MentorCheck["Project unarchived, mentor has >= 1 OPEN task in project, target is assigned to a task in project"]
    Scope -->|"MENTEE_MENTOR"| MenteeCheck["At least 1 OPEN task exists with assigneeId = mentee and mentorId = mentor in unarchived project"]

    OwnerCheck --> ContextCheck["Validate optional projectId / taskId context matches scope"]
    MentorCheck --> ContextCheck
    MenteeCheck --> ContextCheck

    ContextCheck -->|"Allowed"| Proceed["Proceed with Read or Optimistic Broadcast"]
    ContextCheck -->|"Denied"| Reject["Return 403 / Emit message:error (No Broadcast)"]
```

- **Closed-task rule**: If all shared tasks in a `MENTEE_MENTOR` pair are closed/resolved, sending and fetching are blocked, while existing conversation history stays preserved in PostgreSQL so reopening a task restores access.
- **Cross-project isolation**: Project-scoped conversations (`PROJECT_OWNER` and `PROJECT_MENTOR`) reject `projectId`/`taskId` context from a different project.

---

## 4. Optimistic Message Delivery & Asynchronous Persistence

To prevent remote database write latency from delaying real-time chat, Socket.IO decouples **recipient delivery** from **PostgreSQL insertion**:

```mermaid
sequenceDiagram
    actor Sender
    participant S_IDB as "Sender IndexedDB"
    participant Server as "Socket.IO + Auth Service"
    participant DB as "PostgreSQL"
    actor Recipient

    Sender->>Sender: "Generate clientMessageId (UUID) & render status='sending'"
    Sender->>S_IDB: "Save pending record"
    Sender->>Server: "emit message:send (clientMessageId, content, context)"

    Server->>Server: "1. Validate payload & rate limit"
    Server->>DB: "2. Live authorization query (read-only)"
    DB-->>Server: "Authorized"

    par "Immediate Delivery"
        Server->>Recipient: "emit message:new-message (pending=true, status='sending')"
        Server-->>Sender: "emit message:new-message + ACK (accepted=true, persisted=false)"
    and "Background Persistence"
        Server->>DB: "3. INSERT ... ON CONFLICT (senderId, clientMessageId) DO NOTHING"
        alt "DB Write Succeeds"
            DB-->>Server: "Canonical ChatMessage row"
            Server->>Sender: "emit message:persisted (clientMessageId, message)"
            Server->>Recipient: "emit message:persisted (clientMessageId, message)"
            Sender->>S_IDB: "Remove pending record & mark status='sent'"
        else "DB Write Fails"
            DB-->>Server: "Transient error"
            Server-->>Sender: "emit message:persistence-failed (clientMessageId, retryable=true)"
            Sender->>S_IDB: "Keep failed record for backoff / manual retry"
        end
    end
```

### Message State Lifecycle

```mermaid
stateDiagram-v2
    [*] --> sending : "User hits Enter (UUID assigned)"
    sending --> sent : "message:persisted received"
    sending --> failed : "message:persistence-failed or ACK error"
    failed --> sending : "Auto backoff retry or user clicks Retry (same clientMessageId)"
    sent --> [*]
```

### Failure, Retry & Reconnect Behavior
1. **IndexedDB Queue (`src/lib/chat-pending-store.ts`)**: Outgoing messages are stored in IndexedDB (`buildlab_chat_pending_v1`) before emission and deleted only after persistence confirmation (`message:persisted` or HTTP `201`).
2. **Idempotent Retries**: Retries reuse the original `clientMessageId`. An in-flight `Set<string>` lock prevents simultaneous duplicate retries. Transient failures (`message:persistence-failed` with `retryable: true`) run up to 2 exponential backoff retries (`1.5s`, `3s`) before surfacing the manual **Retry** button.
3. **Reconnection Recovery**: On `socket.on("connect")`, the client reads unconfirmed `"sending"` records from IndexedDB and resubmits them with their original `clientMessageId`. PostgreSQL `ON CONFLICT DO NOTHING` returns the existing canonical record if it was already saved before disconnect.
4. **Recipient Protection**: Recipients render `message:new-message` immediately, reconcile in-place on `message:persisted` using `clientMessageId`, never receive `message:persistence-failed`, and cannot retry on a sender's behalf.
5. **Known Reliability Limitation**: Because broadcast precedes database write, if both the Node server crashes before persisting AND the sender closes/clears local IndexedDB before reconnecting, a broadcasted message would not exist in PostgreSQL. Stronger guarantees would require a server-side durable queue or transactional outbox.

---

## 5. Frontend Workspace & Contact Grouping

`useMenteeChat` aggregates threads across all four backend buckets (`mentors`, `ownerProjects`, `mentorProjects`, `directConversations`) into **one unified tab per contact** (`contact:<userId>`), even when two users collaborate across multiple projects or roles.

```mermaid
flowchart TD
    API["GET /api/chat (Initial Payload)"] --> Buckets["4 Thread Buckets (mentors, ownerProjects, mentorProjects, directConversations)"]
    Buckets --> Group["Group by counterpart userId (tabKey = contact:userId)"]
    Group --> Tabs["MentorTabsBar (1 tab per contact + '+' contact picker)"]
    Group --> Sidebar["ChatSidebar (All shared projects & tasks for selected contact)"]
    Sidebar -->|"Click Task"| Context["Set SelectedTaskContext & resolve matching project source/conversation"]
    Tabs -->|"Switch Contact"| Messages["ConversationMessages (Merged history + optimistic bubbles + read ticks)"]
```

- **Top Tabs (`MentorTabsBar`)**: Shows open contact tabs and a `+` dropdown listing all eligible contacts (one entry per person).
- **Task Sidebar (`ChatSidebar`)**: Displays every project and task linking the logged-in user and the active contact tab; clicking a task attaches `(projectId, taskId)` context without changing the contact tab.
- **HTTP Fallback**: If Socket.IO returns `404` (e.g., running plain `next dev` instead of `server.ts`), `useMenteeChat` automatically switches to `"http"` mode using `POST /api/chat/conversations/[conversationId]/messages` and 15-second focus polling.

---

## 6. Key Files Reference

| Layer | File | Responsibility |
|---|---|---|
| Server Bootstrap | [server.ts](../../server.ts) | Hosts Next.js + Socket.IO on one HTTP server |
| Socket Server | [src/lib/services/chat-socket.service.ts](../../src/lib/services/chat-socket.service.ts) | Handshake auth, presence, rooms, optimistic broadcast, async persistence dispatch |
| Message Service | [src/lib/services/chat-message.service.ts](../../src/lib/services/chat-message.service.ts) | `authorizeAndPrepareMessage`, idempotent `persistPreparedChatMessage`, `markConversationMessagesRead` |
| Auth Service | [src/lib/services/chat-authorization.service.ts](../../src/lib/services/chat-authorization.service.ts) | Live DB checks across Owner, Mentor, Mentee scopes and task context |
| Query Service | [src/lib/services/chat-query.service.ts](../../src/lib/services/chat-query.service.ts) | Batched initial `/api/chat` payload & cursor-paginated history |
| Contracts | [src/lib/services/chat-types.ts](../../src/lib/services/chat-types.ts) | Zod schemas & Socket/REST DTO types |
| Client Hook | [src/hooks/useMenteeChat.ts](../../src/hooks/useMenteeChat.ts) | Contact deduplication, optimistic state, reconciliation, retry & reconnect |
| Pending Store | [src/lib/chat-pending-store.ts](../../src/lib/chat-pending-store.ts) | IndexedDB durable storage for unsaved outgoing messages |
| UI Components | [src/components/chat/](../../src/components/chat/MenteeChatWorkspace.tsx) | Workspace layout, tabs, sidebar, message list, composer |
