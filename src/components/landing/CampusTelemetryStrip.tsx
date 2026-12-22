"use client";

import React from "react";
import { Card } from "@astryxdesign/core/Card";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { StatusDot } from "@astryxdesign/core/StatusDot";
import { Text } from "@astryxdesign/core/Text";
import { MediaTheme } from "@astryxdesign/core/theme";
import type { BuildLabThemeVariant } from "@/hooks/useDocumentThemeMode";

interface CampusTelemetryStripProps {
  repoCount: number;
  taskCount: number;
  openRoleCount: number;
  contributorCount: number;
  verifiedCount: number;
  totalEventsCount: number;
  weeklyBars: number[];
  variant: BuildLabThemeVariant;
}

export const CampusTelemetryStrip: React.FC<CampusTelemetryStripProps> = ({
  repoCount,
  taskCount,
  openRoleCount,
  contributorCount,
  verifiedCount,
  totalEventsCount,
  weeklyBars,
  variant,
}) => {
  const isEyeProtect = variant === "eye-protect";
  const peakBarClass = "w-2 rounded-[3px] bg-[var(--accent-primary)]";

  const bars = weeklyBars.length > 0 ? weeklyBars : [28, 40, 34, 52, 46, 60, 54, 70, 66, 94];

  return (
    <div className="mt-8 sm:mt-10">
      <VStack gap={4}>
        <HStack hAlign="between" vAlign="center" wrap="wrap" gap={2}>
          <Text type="label" color="secondary">Live campus snapshot</Text>
          <Text type="supporting" color="disabled">
            {`${totalEventsCount} commit & PR records · ${verifiedCount} GitHub webhook-verified`}
          </Text>
        </HStack>

        {/* Asymmetric 12-column rhythm: Copper & Slate architecture with warm amber role cues */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-4">
          <Card
            padding={5}
            className="lg:col-span-4 relative overflow-hidden dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
          >
            <div className="flex items-end justify-between gap-4 h-full min-h-[118px]">
              <VStack gap={2} className="relative z-10">
                <Text type="label" color="secondary">Active repositories</Text>
                <Text size="3xl" weight="medium" hasTabularNumbers>
                  {repoCount}
                </Text>
                <Text type="supporting" color="accent">
                  Across I2IT branches
                </Text>
              </VStack>

              <MediaTheme mode="dark">
                <div
                  aria-hidden="true"
                  className="hidden sm:flex flex-col justify-between w-[132px] h-[84px] rounded-xl p-3 shrink-0 border border-white/15 -rotate-6 translate-y-1 select-none"
                  style={{
                    background: isEyeProtect
                      ? "linear-gradient(145deg, #2a2118 0%, #17120d 65%, #120e0a 100%)"
                      : "linear-gradient(145deg, #20222a 0%, #14161d 62%, #0e1016 100%)",
                    boxShadow: "inset 0 1px 0 rgba(255,255,255,0.14), 0 14px 28px rgba(0,0,0,0.45)",
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span className="h-3.5 w-5 rounded-[3px] border border-amber-300/45 bg-gradient-to-br from-amber-200/35 to-amber-500/15 inline-block" />
                    <StatusDot variant={isEyeProtect ? "warning" : "success"} label="Verified repo pass" />
                  </div>
                  <div className="space-y-0.5">
                    <div className="font-mono text-[9px] text-zinc-400 tracking-wider">BUILDLAB · I2IT</div>
                    <div className="font-mono text-[10px] text-zinc-100 font-medium">PRN REGISTRY</div>
                  </div>
                </div>
              </MediaTheme>
            </div>
          </Card>

          <Card padding={5} className="lg:col-span-2">
            <VStack gap={2} height="100%" vAlign="between">
              <Text type="label" color="secondary">Starter issues</Text>
              <Text size="3xl" weight="medium" hasTabularNumbers>
                {taskCount}
              </Text>
              <span className="text-xs font-mono text-amber-600 dark:text-amber-400">
                Claimable tasks
              </span>
            </VStack>
          </Card>

          <Card padding={5} className="lg:col-span-2">
            <VStack gap={2} height="100%" vAlign="between">
              <Text type="label" color="secondary">Open roles</Text>
              <Text size="3xl" weight="medium" hasTabularNumbers>
                {openRoleCount}
              </Text>
              <span className="text-xs font-mono text-amber-600 dark:text-amber-400">
                Team openings
              </span>
            </VStack>
          </Card>

          <Card
            padding={5}
            className="lg:col-span-4 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
          >
            <div className="flex items-end justify-between gap-4 h-full min-h-[118px]">
              <VStack gap={2}>
                <Text type="label" color="secondary">Active contributors</Text>
                <Text size="3xl" weight="medium" hasTabularNumbers>
                  {contributorCount}
                </Text>
                <Text type="supporting" color="accent">
                  Verified PR rosters
                </Text>
              </VStack>

              <div
                aria-label="10-week live campus commit spectrum"
                className="flex items-end gap-1.5 h-[74px] pb-0.5 shrink-0"
              >
                {bars.map((heightPct, idx) => {
                  const isLatest = idx === bars.length - 1;
                  return (
                    <span
                      key={idx}
                      style={{ height: `${heightPct}%` }}
                      className={
                        isLatest
                          ? `${peakBarClass} transition-[height] duration-300`
                          : "w-2 rounded-[3px] bg-[var(--border-default)] transition-[height] duration-300"
                      }
                    />
                  );
                })}
              </div>
            </div>
          </Card>
        </div>
      </VStack>
    </div>
  );
};
