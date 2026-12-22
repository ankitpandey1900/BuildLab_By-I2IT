"use client";

import React from "react";
import { Check, Copy, GitBranch, GitMerge } from "lucide-react";
import { Avatar } from "@astryxdesign/core/Avatar";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { IconButton } from "@astryxdesign/core/IconButton";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { StatusDot } from "@astryxdesign/core/StatusDot";
import { Text } from "@astryxdesign/core/Text";
import { MediaTheme } from "@astryxdesign/core/theme";
import { TechBadge } from "../ui/TechBadge";

interface WorkflowArtifactsProps {
  claimedTask: boolean;
  onToggleClaim: () => void;
  copiedSha: boolean;
  onCopySha: () => void;
}

export const StudentIdArtifact: React.FC = () => (
  <MediaTheme mode="dark">
    <div
      className="w-full rounded-xl p-4 border border-white/15 flex flex-col justify-between gap-4 min-h-[188px]"
      style={{
        background: "linear-gradient(150deg, #21232b 0%, #14151b 58%, #101715 100%)",
        boxShadow: "inset 0 1px 0 rgba(255,255,255,0.14), 0 12px 28px rgba(0,0,0,0.38)",
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="h-4 w-6 rounded-[4px] border border-amber-300/40 bg-gradient-to-br from-amber-200/35 to-amber-500/15 inline-block" />
          <span className="font-mono text-[11px] text-zinc-400">I2IT DEVELOPER PASS</span>
        </div>
        <div className="flex items-center gap-1.5">
          <StatusDot variant="success" label="Verified identity" />
          <span className="font-mono text-[11px] text-emerald-400">Active</span>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <Avatar name="Aarav Sharma" size="md" tooltip={false} />
        <div className="min-w-0">
          <div className="text-sm font-medium text-white truncate">Aarav Sharma</div>
          <div className="font-mono text-[11.5px] text-zinc-400">CE &apos;26 · @aarav-sharma</div>
        </div>
      </div>

      <div className="pt-2.5 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-zinc-400">
        <span>PRN 7223 4012 A</span>
        <span className="text-zinc-200">ROLL 33104</span>
      </div>
    </div>
  </MediaTheme>
);

export const IssueTicketArtifact: React.FC<{
  claimed: boolean;
  onToggle: () => void;
}> = ({ claimed, onToggle }) => (
  <Card variant="muted" padding={4} width="100%">
    <VStack gap={3}>
      <HStack hAlign="between" vAlign="center" gap={2}>
        <HStack gap={1.5} vAlign="center" className="min-w-0">
          <GitBranch size={14} strokeWidth={1.5} className="text-[var(--accent-primary)] shrink-0" aria-hidden="true" />
          <Text type="code" size="xsm" color="secondary" maxLines={1}>
            fix/sim800l-fallback
          </Text>
        </HStack>
        <HStack gap={1.5} vAlign="center" className="shrink-0">
          <Text type="code" size="xsm" color="accent">+48</Text>
          <Text type="code" size="xsm" color="disabled">-12</Text>
        </HStack>
      </HStack>

      <Card padding={3} width="100%">
        <VStack gap={2}>
          <HStack gap={2} vAlign="center">
            <Text type="code" size="xsm" color="secondary">#18</Text>
            <Text size="sm" weight="medium">Configure SIM800L cellular fallback</Text>
          </HStack>
          <HStack gap={1.5} wrap="wrap">
            <TechBadge name="C++" size="sm" />
            <TechBadge name="ESP32" size="sm" />
            <TechBadge name="MQTT" size="sm" />
          </HStack>
        </VStack>
      </Card>

      <HStack hAlign="between" vAlign="center" wrap="wrap" gap={2}>
        <HStack gap={2} vAlign="center" className="min-w-0">
          <Avatar name="Rohan Deshmukh" size="xsm" tooltip={false} />
          <Text type="code" size="xsm" color="secondary" maxLines={1}>@rohan.deshmukh</Text>
        </HStack>
        <Button
          variant={claimed ? "secondary" : "primary"}
          size="sm"
          label={claimed ? "Claimed" : "Claim task"}
          icon={claimed ? <Check size={14} strokeWidth={1.5} aria-hidden="true" /> : undefined}
          onClick={onToggle}
        />
      </HStack>
    </VStack>
  </Card>
);

export const ReceiptSlipArtifact: React.FC<{
  copiedSha: boolean;
  onCopySha: () => void;
}> = ({ copiedSha, onCopySha }) => (
  <Card variant="muted" padding={4} width="100%">
    <VStack gap={3}>
      <HStack hAlign="between" vAlign="center" wrap="wrap" gap={2}>
        <Text type="code" size="xsm" weight="medium">Receipt #i2it-rec-99b2c3</Text>
        <span className="inline-flex items-center gap-1 rounded border border-emerald-600/35 dark:border-emerald-500/35 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-medium text-emerald-700 dark:text-emerald-400">
          VERIFIED
        </span>
      </HStack>

      <Card padding={3} width="100%">
        <VStack gap={2}>
          <HStack hAlign="between" vAlign="center" wrap="wrap" gap={2}>
            <Text type="supporting" color="secondary">Event</Text>
            <HStack gap={1.5} vAlign="center">
              <GitMerge size={14} strokeWidth={1.5} className="text-emerald-700 dark:text-emerald-400 shrink-0" aria-hidden="true" />
              <Text type="code" size="xsm">pr_merged (PR #12)</Text>
            </HStack>
          </HStack>
          <HStack hAlign="between" vAlign="center" wrap="wrap" gap={2}>
            <Text type="supporting" color="secondary">Commit</Text>
            <HStack gap={1} vAlign="center">
              <Text type="code" size="xsm" hasTabularNumbers>99b2c3d4e5f6</Text>
              <IconButton
                variant="ghost"
                size="sm"
                label={copiedSha ? "Commit SHA copied" : "Copy commit SHA"}
                icon={
                  copiedSha
                    ? <Check size={14} strokeWidth={1.5} aria-hidden="true" />
                    : <Copy size={14} strokeWidth={1.5} aria-hidden="true" />
                }
                onClick={onCopySha}
              />
            </HStack>
          </HStack>
          <HStack hAlign="between" vAlign="center">
            <Text type="supporting" color="secondary">Cohort</Text>
            <Text type="supporting" color="secondary">Computer Engg &apos;26</Text>
          </HStack>
        </VStack>
      </Card>

      <div className="border-t border-dashed border-[var(--border-default)] pt-2.5 flex items-center justify-between font-mono text-[11px] text-[var(--text-tertiary)]">
        <span>{copiedSha ? "Copied SHA to clipboard" : "PGP Key 0x82A1B4F"}</span>
        <span className="text-emerald-700 dark:text-emerald-400">Logged</span>
      </div>
    </VStack>
  </Card>
);

export type { WorkflowArtifactsProps };
