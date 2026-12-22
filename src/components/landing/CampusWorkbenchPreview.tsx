"use client";

import React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  GitBranch,
  GitCommitHorizontal,
  GitPullRequest,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import { Avatar } from "@astryxdesign/core/Avatar";
import { Card } from "@astryxdesign/core/Card";
import { CodeBlock } from "@astryxdesign/core/CodeBlock";
import { Divider } from "@astryxdesign/core/Divider";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { StatusDot } from "@astryxdesign/core/StatusDot";
import { Text } from "@astryxdesign/core/Text";
import { githubLight, oneDarkPro, SyntaxTheme } from "@astryxdesign/core/theme/syntax";
import type { BuildLabThemeVariant } from "@/hooks/useDocumentThemeMode";
import type { CampusContributionEvent } from "@/lib/campus-activity";
import type { Project } from "@/types";
import { deriveBranchSlug } from "./CampusShipBoard";

interface CampusWorkbenchPreviewProps {
  activeTab: "cli" | "receipt";
  onTabChange: (next: "cli" | "receipt") => void;
  variant: BuildLabThemeVariant;
  project?: Project | null;
  receipt?: CampusContributionEvent | null;
}

export const CampusWorkbenchPreview: React.FC<CampusWorkbenchPreviewProps> = ({
  activeTab,
  onTabChange,
  variant,
  project,
  receipt,
}) => {
  const syntaxTheme = variant === "light" ? githubLight : oneDarkPro;
  const isEyeProtect = variant === "eye-protect";
  const accentIcon = "text-[var(--accent-primary)]";
  const prefersReducedMotion = useReducedMotion();

  const slug = project?.slug || "lab-scheduler-iot";
  const repoUrl =
    project?.repoUrl || `https://github.com/college-dev/${slug}.git`;
  const branchSlug = deriveBranchSlug(project);
  const firstTask = project?.tasks?.[0];
  const maintainerName = project?.owner.name || "Aarav Sharma";
  const maintainerHandle = project?.owner.username || "aarav.sharma";

  const openTasksCount =
    project?.tasks?.filter((t) => t.status === "open").length ?? 1;
  const resolvedTasksCount =
    project?.tasks?.filter((t) => t.status === "resolved").length ?? 1;
  const totalTasksCount = Math.max(1, project?.tasks?.length ?? 2);
  const progressPct = Math.min(
    92,
    Math.max(22, Math.round(((resolvedTasksCount + 1) / (totalTasksCount + 1)) * 100))
  );

  const shortSha = (receipt?.sha || project?.id || "99b2c3d4")
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(0, 8);

  const cliCode = `# Clone live campus repository & inspect open starter task
git clone ${repoUrl}
cd ${slug}
git checkout -b ${branchSlug}

# ${firstTask ? `Task: ${firstTask.title} (${firstTask.difficulty})` : "Starter task"} · Reviewer: @${maintainerHandle}
git commit -S -m "feat(${slug}): ${firstTask?.title.slice(0, 46) || "implement starter contribution"}"
git push -u origin ${branchSlug}`;

  const receiptCode = JSON.stringify(
    {
      receiptId: receipt?.id || `rec_${slug}_live`,
      project: receipt?.repo || `college-dev/${slug}`,
      contributor: {
        name: receipt?.contributorName || maintainerName,
        handle: receipt?.contributorHandle || maintainerHandle,
        collegeVerified: true,
      },
      action: receipt?.type || "pr_merged",
      title: receipt?.title || `Contribution verified on ${project?.name || slug}`,
      commitSha: receipt?.sha || shortSha,
      verifiedBy: receipt?.verifiedByGitHub
        ? "GitHub Webhook + I2IT PRN Registry"
        : "I2IT Campus Activity Ledger",
      timestamp: receipt?.createdAt || project?.lastActivity || "2026-10-29T14:22:10Z",
    },
    null,
    2
  );

  return (
    <div id="workbench" className="scroll-mt-24">
      <Card
        padding={0}
        width="100%"
        elevation="med"
        className="dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
      >
        {/* Top Bar */}
        <HStack
          hAlign="between"
          vAlign="center"
          gap={4}
          wrap="wrap"
          paddingInline={5}
          paddingBlock={3}
        >
          <HStack gap={2} vAlign="center">
            <Terminal size={16} strokeWidth={1.5} className={`${accentIcon} shrink-0`} aria-hidden="true" />
            <Text type="code" size="sm" weight="medium">
              i2it-campus-workbench
            </Text>
            <Text type="code" size="xsm" color="secondary" className="hidden sm:inline">
              {`~/repos/${slug}`}
            </Text>
          </HStack>

          <SegmentedControl
            value={activeTab}
            onChange={(val) => onTabChange(val as "cli" | "receipt")}
            label="Contribution preview mode"
            size="sm"
          >
            <SegmentedControlItem value="cli" label="cli-session.sh" />
            <SegmentedControlItem value="receipt" label="verified-receipt.json" />
          </SegmentedControl>
        </HStack>

        <Divider variant="subtle" />

        {/* Split Product Workbench: Live Code Pane + Repository Review Inspector */}
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_320px]">
          <div className="min-w-0">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={`${activeTab}-${slug}`}
                initial={prefersReducedMotion ? false : { opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              >
                <SyntaxTheme theme={syntaxTheme}>
                  <CodeBlock
                    code={activeTab === "cli" ? cliCode : receiptCode}
                    language={activeTab === "cli" ? "bash" : "json"}
                    hasLanguageLabel={false}
                    hasCopyButton
                    container="section"
                    width="100%"
                    size="md"
                  />
                </SyntaxTheme>
              </motion.div>
            </AnimatePresence>
          </div>

          <div className="border-t lg:border-t-0 lg:border-l border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)]/45 p-5 flex flex-col justify-between gap-4">
            <VStack gap={4}>
              <HStack hAlign="between" vAlign="center">
                <Text type="label" color="secondary">Live repo inspection</Text>
                <HStack gap={1.5} vAlign="center">
                  <StatusDot
                    variant={isEyeProtect ? "warning" : "success"}
                    label={receipt?.verifiedByGitHub ? "Webhook Verified" : "Active repo"}
                  />
                  <Text type="code" size="xsm" color="accent">
                    {receipt?.verifiedByGitHub ? "Verified" : "Active"}
                  </Text>
                </HStack>
              </HStack>

              <VStack gap={1.5}>
                <HStack gap={1.5} vAlign="center">
                  <GitBranch size={14} strokeWidth={1.5} className="text-[var(--text-tertiary)] shrink-0" aria-hidden="true" />
                  <Text type="code" size="xsm" maxLines={1}>
                    {branchSlug}
                  </Text>
                </HStack>

                {/* Live Issue / Task Progress Spec Bar */}
                <div className="pt-1 space-y-1.5">
                  <div className="flex items-center justify-between font-mono text-[11px]">
                    <span className="text-emerald-700 dark:text-emerald-400">
                      {`${openTasksCount} starter task${openTasksCount === 1 ? "" : "s"}`}
                    </span>
                    <span className="text-amber-600 dark:text-amber-400">
                      {`${project?.openRoles.length ?? 0} role${(project?.openRoles.length ?? 0) === 1 ? "" : "s"} open`}
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[var(--border-subtle)] overflow-hidden flex">
                    <div
                      style={{ width: `${progressPct}%` }}
                      className="h-full transition-[width] duration-300 bg-[var(--accent-primary)]"
                    />
                    <div className="h-full bg-[var(--border-default)] flex-1" />
                  </div>
                </div>
              </VStack>

              <Divider variant="subtle" />

              <HStack hAlign="between" vAlign="center">
                <HStack gap={2} vAlign="center">
                  <Avatar
                    name={maintainerName}
                    src={project?.owner.avatarUrl}
                    size="xsm"
                    tooltip={false}
                  />
                  <VStack gap={0}>
                    <Text size="xsm" weight="medium">{maintainerName}</Text>
                    <Text type="code" size="xsm" color="secondary">{`@${maintainerHandle}`}</Text>
                  </VStack>
                </HStack>
                <HStack gap={1} vAlign="center">
                  <GitPullRequest size={13} strokeWidth={1.5} className="text-amber-500 dark:text-amber-400" aria-hidden="true" />
                  <Text type="code" size="xsm" color="secondary">Reviewer</Text>
                </HStack>
              </HStack>
            </VStack>

            <VStack gap={2}>
              <Divider variant="subtle" />
              <HStack hAlign="between" vAlign="center">
                <HStack gap={1.5} vAlign="center">
                  <GitCommitHorizontal size={14} strokeWidth={1.5} className={`${accentIcon} shrink-0`} aria-hidden="true" />
                  <Text type="code" size="xsm" hasTabularNumbers>{shortSha}</Text>
                </HStack>
                <HStack gap={1} vAlign="center">
                  <ShieldCheck size={14} strokeWidth={1.5} className={`${accentIcon} shrink-0`} aria-hidden="true" />
                  <Text type="code" size="xsm" color="secondary">
                    {receipt?.verifiedByGitHub ? "Webhook" : "PRN"}
                  </Text>
                </HStack>
              </HStack>
            </VStack>
          </div>
        </div>
      </Card>
    </div>
  );
};
