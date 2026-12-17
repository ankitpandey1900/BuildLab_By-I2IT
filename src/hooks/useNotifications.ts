"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { NotificationItem } from "@/types";

const POLL_INTERVAL_MS = 60_000;

interface UseNotificationsOptions {
  isGuest: boolean;
  initialNotifications?: NotificationItem[];
}

interface NotificationsApiResponse {
  notifications?: NotificationItem[];
  unreadCount?: number;
}

export function useNotifications({
  isGuest,
  initialNotifications = [],
}: UseNotificationsOptions) {
  const [notifications, setNotifications] = useState<NotificationItem[]>(initialNotifications);
  const [unreadCount, setUnreadCount] = useState<number>(
    () => initialNotifications.filter((n) => !n.readAt).length
  );
  const [error, setError] = useState<string | null>(null);

  const notificationsRef = useRef<NotificationItem[]>(notifications);
  const unreadCountRef = useRef<number>(unreadCount);
  const activeControllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    notificationsRef.current = notifications;
  }, [notifications]);

  useEffect(() => {
    unreadCountRef.current = unreadCount;
  }, [unreadCount]);

  const fetchNotifications = useCallback(async () => {
    if (isGuest) return;

    activeControllerRef.current?.abort();
    const controller = new AbortController();
    activeControllerRef.current = controller;

    try {
      const response = await fetch("/api/notifications", {
        method: "GET",
        signal: controller.signal,
        cache: "no-store",
      });

      if (!response.ok) {
        return;
      }

      const data = (await response.json()) as NotificationsApiResponse | NotificationItem[];
      if (controller.signal.aborted) return;

      if (Array.isArray(data)) {
        setNotifications(data);
        setUnreadCount(data.filter((n) => !n.readAt).length);
      } else if (Array.isArray(data.notifications)) {
        const list = data.notifications;
        setNotifications(list);
        setUnreadCount(
          typeof data.unreadCount === "number"
            ? data.unreadCount
            : list.filter((n) => !n.readAt).length
        );
      }
      setError(null);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
    }
  }, [isGuest]);

  useEffect(() => {
    if (isGuest) {
      return;
    }

    void fetchNotifications();

    const intervalId = window.setInterval(() => {
      void fetchNotifications();
    }, POLL_INTERVAL_MS);

    const handleFocus = () => {
      void fetchNotifications();
    };

    window.addEventListener("focus", handleFocus);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", handleFocus);
      activeControllerRef.current?.abort();
    };
  }, [isGuest, fetchNotifications]);

  const markAsRead = useCallback(
    async (id?: string): Promise<boolean> => {
      if (isGuest) return false;

      const prevNotifications = notificationsRef.current;
      const prevUnreadCount = unreadCountRef.current;
      const readAtIso = new Date().toISOString();

      const nextNotifications = prevNotifications.map((item) => {
        if (item.readAt) return item;
        if (!id || item.id === id) {
          return { ...item, readAt: readAtIso };
        }
        return item;
      });
      const nextUnreadCount = nextNotifications.filter((n) => !n.readAt).length;

      setNotifications(nextNotifications);
      setUnreadCount(nextUnreadCount);
      setError(null);

      try {
        const response = await fetch("/api/notifications", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(id ? { id } : {}),
        });

        if (!response.ok) {
          throw new Error("Failed to update notification read state.");
        }

        const data = (await response.json().catch(() => null)) as {
          unreadCount?: number;
        } | null;
        if (typeof data?.unreadCount === "number") {
          setUnreadCount(data.unreadCount);
        }
        return true;
      } catch {
        // Optimistic rollback on failure
        setNotifications(prevNotifications);
        setUnreadCount(prevUnreadCount);
        setError("Unable to update notifications. Please try again.");
        return false;
      }
    },
    [isGuest]
  );

  return {
    notifications,
    unreadCount,
    error,
    refresh: fetchNotifications,
    markAsRead,
  };
}
