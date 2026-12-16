-- AlterTable: Add idempotency key clientMessageId to ChatMessage
ALTER TABLE "ChatMessage" ADD COLUMN IF NOT EXISTS "clientMessageId" TEXT;

-- CreateIndex: Ensure duplicate retries with the same senderId and clientMessageId produce a single record
CREATE UNIQUE INDEX IF NOT EXISTS "ChatMessage_senderId_clientMessageId_key"
  ON "ChatMessage"("senderId", "clientMessageId");
