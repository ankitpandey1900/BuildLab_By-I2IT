
import React from "react";
import { cn } from "../../lib/utils";

type SpotlightProps = {
  className?: string;
  fill?: string;
  side?: "left" | "right";
};

export const Spotlight = ({ className, fill = "white", side = "left" }: SpotlightProps) => {
  const isRight = side === "right";
  const resolvedColor = fill === "white" ? "rgba(255, 255, 255, 0.08)" : fill;

  return (
    <div
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute z-[1] h-[420px] w-[640px] lg:w-[820px] opacity-60",
        className
      )}
      style={{
        background: `radial-gradient(ellipse 65% 55% at ${isRight ? "75% 25%" : "25% 25%"}, ${resolvedColor} 0%, transparent 72%)`,
        opacity: fill === "white" ? 0.9 : 0.14,
      }}
    />
  );
};
