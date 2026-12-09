-- AlterTable: Add project scoping and scopeKey to Conversation
ALTER TABLE "Conversation" ADD COLUMN IF NOT EXISTS "projectId" TEXT;
ALTER TABLE "Conversation" ADD COLUMN IF NOT EXISTS "scope" TEXT NOT NULL DEFAULT 'MENTEE_MENTOR';
ALTER TABLE "Conversation" ADD COLUMN IF NOT EXISTS "scopeKey" TEXT;

-- Backfill scopeKey for any pre-existing MENTEE_MENTOR rows
UPDATE "Conversation"
SET "scopeKey" = "scope" || ':' || COALESCE("projectId", 'global') || ':' || "mentorId" || ':' || "menteeId"
WHERE "scopeKey" IS NULL;

-- Drop old 2-column unique index so project-scoped owner/mentor conversations can coexist with mentee-mentor chats
DROP INDEX IF EXISTS "Conversation_mentorId_menteeId_key";

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "Conversation_scopeKey_key" ON "Conversation"("scopeKey");
CREATE UNIQUE INDEX IF NOT EXISTS "Conversation_scope_projectId_mentorId_menteeId_key" ON "Conversation"("scope", "projectId", "mentorId", "menteeId");
CREATE INDEX IF NOT EXISTS "Conversation_projectId_lastMessageAt_idx" ON "Conversation"("projectId", "lastMessageAt");

-- AddForeignKey
DO $$ BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'Conversation_projectId_fkey'
    ) THEN
        ALTER TABLE "Conversation" ADD CONSTRAINT "Conversation_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;
