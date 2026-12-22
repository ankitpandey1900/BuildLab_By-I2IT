"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Header } from "@/components/Header";
import { MenteeChatWorkspace } from "@/components/chat/MenteeChatWorkspace";
import { authClient } from "@/lib/auth-client";
import type { NotificationItem, StudentProfile } from "@/types";

interface ChatPageClientProps {
  currentUser: StudentProfile;
  initialNotifications: NotificationItem[];
  initialMentorId?: string | null;
  initialProjectId?: string | null;
  initialWorkspaceMode?: "mentee" | "mentor" | "owner" | "direct" | null;
}

export const ChatPageClient: React.FC<ChatPageClientProps> = ({
  currentUser,
  initialNotifications,
  initialMentorId = null,
  initialProjectId = null,
  initialWorkspaceMode = null,
}) => {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState("");
  const [notifications, setNotifications] =
    useState<NotificationItem[]>(initialNotifications);

  const handleMarkNotificationsRead = async () => {
    try {
      await fetch("/api/notifications", { method: "PATCH" });
      setNotifications((prev) =>
        prev.map((n) => ({ ...n, readAt: new Date().toISOString() }))
      );
    } catch {
      // ignore
    }
  };

  const handleSignOut = async () => {
    await authClient.signOut();
    window.location.assign("/sign-in");
  };

  return (
    <div className="h-[100dvh] overflow-hidden flex flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <Header
        currentTab="chat"
        setCurrentTab={() => {
          router.push("/dashboard");
        }}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        currentUser={currentUser}
        pendingRequestsCount={0}
        notifications={notifications}
        onMarkNotificationsRead={handleMarkNotificationsRead}
        onOpenCreateProject={() => router.push("/dashboard")}
        onSignOut={handleSignOut}
      />

      <MenteeChatWorkspace
        currentUserId={currentUser.id}
        initialMentorId={initialMentorId}
        initialProjectId={initialProjectId}
        initialWorkspaceMode={initialWorkspaceMode}
      />
    </div>
  );
};
