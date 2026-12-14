export interface PendingChatMessageRecord {
  clientMessageId: string;
  userId: string;
  conversationId: string;
  targetSourceKey: string;
  senderId: string;
  content: string;
  type: "TEXT";
  projectId: string | null;
  taskId: string | null;
  status: "sending" | "failed";
  retryable: boolean;
  retryCount: number;
  createdAt: string;
  errorMessage?: string;
}

const DB_NAME = "buildlab_chat_pending_v1";
const STORE_NAME = "pending_messages";
const DB_VERSION = 1;

const memoryFallback = new Map<string, PendingChatMessageRecord>();

function hasIndexedDb(): boolean {
  return typeof window !== "undefined" && typeof window.indexedDB !== "undefined";
}

function openPendingDb(): Promise<IDBDatabase | null> {
  if (!hasIndexedDb()) return Promise.resolve(null);

  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, {
            keyPath: "clientMessageId",
          });
          store.createIndex("userId", "userId", { unique: false });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function savePendingMessage(
  record: PendingChatMessageRecord
): Promise<void> {
  memoryFallback.set(record.clientMessageId, record);
  const db = await openPendingDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function loadPendingMessages(
  userId: string
): Promise<PendingChatMessageRecord[]> {
  if (!userId) return [];
  const db = await openPendingDb();
  if (!db) {
    return Array.from(memoryFallback.values()).filter(
      (r) => r.userId === userId
    );
  }

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readonly");
      const index = tx.objectStore(STORE_NAME).index("userId");
      const req = index.getAll(userId);
      req.onsuccess = () => {
        const rows = Array.isArray(req.result)
          ? (req.result as PendingChatMessageRecord[])
          : [];
        db.close();
        resolve(rows);
      };
      req.onerror = () => {
        db.close();
        resolve(
          Array.from(memoryFallback.values()).filter((r) => r.userId === userId)
        );
      };
    } catch {
      db.close();
      resolve(
        Array.from(memoryFallback.values()).filter((r) => r.userId === userId)
      );
    }
  });
}

export async function removePendingMessage(
  clientMessageId: string
): Promise<void> {
  memoryFallback.delete(clientMessageId);
  const db = await openPendingDb();
  if (!db) return;

  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(clientMessageId);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}
