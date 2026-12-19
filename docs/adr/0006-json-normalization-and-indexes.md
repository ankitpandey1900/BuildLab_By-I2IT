# ADR-0006: JSON Normalization Boundary and Index Strategy

- **Status:** Accepted  
- **Date:** 2026-12-17  
- **Decision Makers:** BuildLab Engineering Team (Developer 02)  
- **Technical Story:** B23 — JSON Normalization and Indexes ADR

---

## Context & Problem Statement

BuildLab relies on PostgreSQL via Prisma (`prisma/schema.prisma`) across core workflows: project lifecycle and directory discovery, task hydration and assignment, collaboration requests, community support review, audit logging, and real-time mentor/student messaging.

Because earlier iterations of the schema stored several variable-length lists and document payloads as text columns rather than relational join tables, the codebase mixes three distinct storage forms:

1. **Relational tables with explicit foreign keys and constraints:** Core workflow entities, memberships, permissions, state transitions, and messaging.
2. **Native PostgreSQL JSONB (Prisma `Json?`):** Currently used only for `AuditEvent.metadata`, where Prisma `Json?` maps to PostgreSQL `jsonb`.
3. **Stringified JSON stored in `String` / `String?` text columns:** Used for bounded lists (`String @default("[]")`) across `Project`, `User`, `ProjectTask`, and `SupportApplication`, as well as `Project.readme` (`String?`), which holds either serialized structured JSON or raw Markdown.

Without an explicit architectural boundary, teams risk two failure modes:
- Over-normalizing small, bounded display lists into extra join tables and multi-join queries with little product benefit.
- Under-normalizing relational workflows or high-cardinality query fields into opaque strings where PostgreSQL cannot enforce referential integrity, array structure, or index-backed filtering.

This ADR defines the boundary between relational tables, native JSON, and stringified JSON in BuildLab, records the current index inventory, and identifies candidate future indexes for query-plan evaluation.

---

## Decision

We adopt an explicit **JSON Normalization Boundary and Index Governance Policy** without altering `prisma/schema.prisma` in this decision record:

### 1. Current Storage Classification

| Model & Field | Prisma Type | Actual Runtime Format | Classification |
|---|---|---|---|
| `AuditEvent.metadata` | `Json?` | Structured audit context object | Native PostgreSQL `jsonb` (Prisma `Json?`) |
| `Project.tags` | `String @default("[]")` | JSON-encoded `string[]` | Stringified JSON list (NOT native DB JSON) |
| `Project.skills` | `String @default("[]")` | JSON-encoded `string[]` | Stringified JSON list (NOT native DB JSON) |
| `Project.teamNeeds` | `String @default("[]")` | JSON-encoded `string[]` | Stringified JSON list (NOT native DB JSON) |
| `Project.links` | `String @default("[]")` | JSON-encoded link array | Stringified JSON list (NOT native DB JSON) |
| `User.skills` | `String @default("[]")` | JSON-encoded `string[]` | Stringified JSON list (NOT native DB JSON) |
| `User.interests` | `String @default("[]")` | JSON-encoded `string[]` | Stringified JSON list (NOT native DB JSON) |
| `ProjectTask.suggestedFiles` | `String @default("[]")` | JSON-encoded `string[]` | Stringified JSON list (NOT native DB JSON) |
| `SupportApplication.requestedSupport` | `String @default("[]")` | JSON-encoded `string[]` | Stringified JSON list (NOT native DB JSON) |
| `Project.readme` | `String?` | Serialized `ProjectReadme` JSON or Markdown string | Hybrid text/JSON document payload |

### 2. Relational Boundary (Must Remain Relational)

All entities that drive authorization, ownership, lifecycle state, inbox workflows, or ordered communication **must remain relational models** with explicit foreign keys and constraints:

- **Project Ownership & Access:** `Project.ownerId` and `ProjectMember` (`projectId`, `userId`, `role`).
- **Tasks & Contributions:** `ProjectTask` (`projectId`, `assigneeId`, `mentorId`, `status`) and `VerifiedContribution`.
- **Collaboration Workflow:** `CollaborationRequest` and `CollaborationActivity`.
- **Support Review Workflow:** `SupportApplication` (`projectId`, `status`, `reviewedBy`).
- **Notifications & Auditing:** `Notification` and `AuditEvent`.
- **Messaging Architecture:** Preserve the existing **single `Conversation` and `ChatMessage` table architecture**; do not introduce duplicate conversation tables or embed chat threads inside JSON columns.
- **Authentication & Verification:** `User`, `Session`, `Account`, and `Verification`.

### 3. Retained Non-Relational Payloads & Promotion Criteria

Bounded display lists (`tags`, `skills`, `teamNeeds`, `links`, `interests`, `suggestedFiles`, `requestedSupport`), hybrid document content (`Project.readme`), and semi-structured telemetry (`AuditEvent.metadata`) remain in their current columns while they are primarily read/written as whole-record attributes and validated at the API layer.

A field **must be promoted** out of stringified `String` storage—either into a relational table or into a queryable native database type (`Json` / PostgreSQL `String[]` with appropriate indexing)—when **any** of the following triggers occur:

1. **Server-side filtering, aggregation, or sorting** is required inside SQL (`WHERE`, `GROUP BY`, containment `@>`) instead of in-memory filtering on bounded page results.
2. **Per-element foreign keys or lifecycle state** become necessary (for example, individual skill endorsements, per-support-item approval state, or normalized tag taxonomy entities).
3. **Unbounded growth or partial updates** make rewriting the entire serialized payload per mutation a contention or payload-size risk.
4. **Cross-service / direct-SQL consumers** need database-enforced type or element constraints rather than trusting application serialization.

### 4. Application-Layer Parsing and Serialization Responsibilities

Because PostgreSQL treats stringified JSON fields as opaque `TEXT`/`VARCHAR` strings:

- **Write path:** All API route handlers must validate input shapes (e.g., via Zod schemas) before serializing with `JSON.stringify(...)`, avoiding unvalidated string pass-through.
- **Read path:** Server loaders and serializers must parse stringified columns defensively using shared helpers (such as `parseList` in `src/lib/project-access.ts` and guarded `try/catch` `JSON.parse` checks for `Project.readme` as used in client hydration) so corrupted or legacy Markdown/plain-text values cannot crash server rendering.
- *Scope note:* Any existing unguarded `JSON.parse` calls (such as `src/lib/dashboard-projects.ts` when reading `Project.readme`) are documented here as application-level hardening items and are not silently modified by this ADR.

### 5. Existing Index & Unique Constraint Inventory

The investigated workflows currently rely on the following constraints and indexes in `prisma/schema.prisma`:

- **`Project`:** `slug @unique`; `@@index([ownerId, status])`.
- **`ProjectMember`:** `@@unique([projectId, userId])`; `@@index([userId, role])`.
- **`User`:** `email @unique`; `prnNumber @unique`.
- **`Notification`:** `@@index([userId, readAt, createdAt])`.
- **`CollaborationRequest`:** `@@index([projectId, status, createdAt])`; `@@index([applicantId, createdAt])`.
- **`CollaborationActivity`:** `@@index([requestId, createdAt])`.
- **`ProjectTask`:** `@@index([projectId, status])`; `@@index([assigneeId])`; `@@index([mentorId])`; `@@index([assigneeId, mentorId, status])`; `@@index([issueUrl])`.
- **`SupportApplication`:** `projectId @unique`.
- **`AuditEvent`:** `@@index([actorId, createdAt])`.
- **`VerifiedContribution`:** `@@index([userId, createdAt])`; `@@index([projectId])`; `@@index([repo])`; `@@index([deliveryId])`.
- **`Conversation`:** `scopeKey @unique`; `@@unique([scope, projectId, mentorId, menteeId])`; `@@index([menteeId, lastMessageAt])`; `@@index([mentorId, lastMessageAt])`; `@@index([projectId, lastMessageAt])`.
- **`ChatMessage`:** `@@unique([senderId, clientMessageId])`; `@@index([conversationId, createdAt])`; `@@index([projectId])`; `@@index([taskId])`.

### 6. Candidate Future Indexes (Pending Query-Plan Evaluation)

Code inspection of active Prisma queries (`src/lib/dashboard-projects.ts`, `src/app/api/support-applications/route.ts`, `src/app/api/collaboration-requests/route.ts`, `src/app/api/admin/verifications/audit/route.ts`, and `src/app/api/admin/users/[id]/role/route.ts`) shows query predicates and sort orders that do not yet have dedicated composite indexes. These are recorded strictly as **candidates requiring `EXPLAIN ANALYZE` and production workload evaluation** before adding any migration:

| Model | Candidate Index | Observed Query Pattern |
|---|---|---|
| `Project` | `[archivedAt, status, updatedAt]` or `[archivedAt, visibility, updatedAt]` *(alternatives for investigation)* | Directory and dashboard queries include `archivedAt`, `status` and/or `visibility` predicates, and ordering by `updatedAt` and `id` (`orderBy: [{ updatedAt: "desc" }, { id: "asc" }]`). |
| `Project` | `[ownerId, archivedAt]` | Owner archived-project lookup (`ownerId` + `archivedAt: { not: null }`) and owner active-project scoping. |
| `SupportApplication` | `[status, updatedAt]` (or `[updatedAt]`) | Reviewer queue supports optional `status` filtering and lists applications ordered by `updatedAt DESC`; currently only `projectId @unique` exists. |
| `CollaborationRequest` | `[projectId, updatedAt]` and `[applicantId, updatedAt]` | Collaboration inbox orders requests by `updatedAt DESC`, whereas existing indexes end in `createdAt`. |
| `AuditEvent` | `[action, createdAt]` and `[action, target, createdAt]` | Admin audit log queries filter `action IN (...)` ordered by `createdAt DESC`, and role-change rate limiting counts by `action`, `target`, and `createdAt >= windowStart`; currently only `[actorId, createdAt]` exists. |

Specifically for `Project`, `[archivedAt, status, updatedAt]` and `[archivedAt, visibility, updatedAt]` are alternatives for investigation rather than approved index definitions; final selection and column order must depend on `EXPLAIN ANALYZE`, predicate selectivity, and actual workload. No candidate index above may be introduced without verifying selectivity, table size, and write-amplification trade-offs against actual query plans.

---

## Rationale

1. **Pragmatic schema stability:** Core relational entities already model permissions, ownership, tasks, reviews, and conversations accurately. Keeping bounded lists as serialized strings avoids immediate migrations and extra join complexity across SSR loaders and modals.
2. **Clear boundary prevents silent technical debt:** Explicitly distinguishing native PostgreSQL `jsonb` (Prisma `Json?` on `AuditEvent.metadata`) from JSON-encoded strings stored in `String` columns (`String @default("[]")`) and hybrid `Project.readme` prevents contributors from assuming SQL JSONB operators work on text columns.
3. **Evidence-based indexing:** Listing existing indexes separately from unverified candidate indexes prevents speculative index bloat while giving future optimization work an accurate map derived from real queries.

---

## Consequences

### Positive

- **Zero-migration alignment:** Establishes clear engineering guardrails around the existing schema without destabilizing active branches or frozen component contracts.
- **Preserves relational integrity:** Guarantees that authorization, auditability, collaboration state, support reviews, and the single `Conversation`/`ChatMessage` model remain strongly typed and constraint-backed.
- **Focused optimization roadmap:** Surfaces concrete candidate indexes directly tied to observed filter and sort clauses in application code.

### Negative / Trade-offs

- **No database-level array validation for stringified JSON:** PostgreSQL cannot enforce that `tags`, `skills`, `teamNeeds`, `links`, `interests`, `suggestedFiles`, or `requestedSupport` contain valid JSON arrays or specific element types; invalid writes must be blocked by API validation and handled defensively on read.
- **No convenient SQL filtering or indexing on stringified fields:** Queries filtering by individual skills, tags, or requested support items cannot use native PostgreSQL array/JSONB operators or GIN indexes while those columns remain serialized `String` values.
- **Dual-format `Project.readme` parsing burden:** Readers must handle both structured JSON and plain Markdown strings safely at runtime until a single storage format is enforced.
- **Deferred index validation:** Candidate indexes on `Project`, `SupportApplication`, `CollaborationRequest`, and `AuditEvent` are unmeasured recommendations and require `EXPLAIN ANALYZE` verification before schema rollout.
