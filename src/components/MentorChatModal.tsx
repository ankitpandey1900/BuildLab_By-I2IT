"use client";

import React from "react";
import Link from "next/link";
import { X, MessageSquare, ShieldCheck, ExternalLink } from "lucide-react";
import type { Project, StudentProfile } from "../types";
import { MenteeChatWorkspace } from "@/components/chat/MenteeChatWorkspace";

interface MentorChatModalProps {
  isOpen: boolean;
  onClose: () => void;
  project: Project;
  currentUser: StudentProfile;
  onShowVerificationModal: (reason: string) => void;
}

export const MentorChatModal: React.FC<MentorChatModalProps> = ({
  isOpen,
  onClose,
  project,
  currentUser,
  onShowVerificationModal,
}) => {
  const isVerified =
    currentUser.verificationStatus === "VERIFIED" || currentUser.collegeVerified;
  const isGuest = currentUser.isGuest || !currentUser.id;
  const isProjectOwner = project.owner.id === currentUser.id;
  const isPrivilegedRole =
    currentUser.role === "faculty" || currentUser.role === "admin";

  if (!isOpen) return null;

  if (isGuest) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
        <div className="w-full max-w-md p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-default)] shadow-2xl space-y-4 text-center">
          <div className="w-12 h-12 mx-auto rounded-full bg-indigo-500/10 text-indigo-400 flex items-center justify-center">
            <MessageSquare size={24} />
          </div>
          <h3 className="font-bold text-base text-[var(--text-pure)]">
            Sign in required
          </h3>
          <p className="text-xs text-[var(--text-secondary)]">
            To message your project mentor and discuss assigned tasks, please sign in.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="btn btn-secondary btn-sm flex-1 cursor-pointer"
            >
              Cancel
            </button>
            <a href="/sign-in" className="btn btn-primary btn-sm flex-1 cursor-pointer">
              Sign In
            </a>
          </div>
        </div>
      </div>
    );
  }

  if (!isVerified && !isProjectOwner && !isPrivilegedRole) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
        <div className="w-full max-w-md p-6 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-default)] shadow-2xl space-y-4 text-center">
          <div className="w-12 h-12 mx-auto rounded-full bg-amber-500/10 text-amber-400 flex items-center justify-center">
            <ShieldCheck size={24} />
          </div>
          <h3 className="font-bold text-base text-[var(--text-pure)]">
            Campus Verification Required
          </h3>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
            1-on-1 mentor messaging is available for verified BuildLab campus members with an open shared task.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className="btn btn-secondary btn-sm flex-1 cursor-pointer"
            >
              Dismiss
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onShowVerificationModal(
                  "complete campus verification to chat with project mentors"
                );
              }}
              className="btn btn-primary btn-sm flex-1 cursor-pointer"
            >
              Verify Identity
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/75 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-6xl rounded-2xl bg-[#09090b] border border-[#29292f] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-2.5 bg-[#111114] border-b border-[#29292f] flex items-center justify-between gap-3">
          <span className="text-xs font-medium text-[#a1a1aa] truncate">
            {project.name} · {isProjectOwner ? "Owner Chat" : "Mentor Chat"}
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <Link
              href={
                isProjectOwner
                  ? `/chat?scope=owner&projectId=${encodeURIComponent(project.id)}`
                  : `/chat?projectId=${encodeURIComponent(project.id)}`
              }
              onClick={onClose}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#18181b] border border-[#29292f] text-[11px] text-[#c4b5fd] hover:border-[#514166]"
            >
              <span>Full workspace</span>
              <ExternalLink size={11} />
            </Link>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close chat"
              className="p-1.5 rounded-lg text-[#a1a1aa] hover:text-[#f4f4f5] hover:bg-[#18181b] cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <MenteeChatWorkspace
          embedded
          initialProjectId={project.id}
          initialWorkspaceMode={isProjectOwner ? "owner" : undefined}
        />
      </div>
    </div>
  );
};
