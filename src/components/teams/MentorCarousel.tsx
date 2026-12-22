"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import { motion, PanInfo } from "framer-motion";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { TeamMember } from "@/data/teamsData";
import { TeamMemberCard } from "./TeamMemberCard";
import { CarouselIndicators } from "./CarouselIndicators";

interface MentorCarouselProps {
  members?: TeamMember[];
  mentors?: TeamMember[];
  id?: string;
  hasGlow?: boolean;
}

export const MentorCarousel: React.FC<MentorCarouselProps> = ({
  members,
  mentors,
  id = "mentors",
  hasGlow = true,
}) => {
  const memberList = members || mentors || [];
  const [activeIndex, setActiveIndex] = useState(0);
  const [flippedIndex, setFlippedIndex] = useState<number | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState(0);

  const total = memberList.length;
  const maxIndex = Math.max(0, total - 1);
  const isCardFlipped = flippedIndex !== null;

  // ResizeObserver to calculate exact pixel positioning for responsive centering
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateWidth = () => {
      setContainerWidth(el.offsetWidth);
    };

    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);

    return () => observer.disconnect();
  }, []);

  const goTo = useCallback(
    (next: number) => {
      if (total <= 1) return;
      setFlippedIndex(null);
      if (next < 0) {
        setActiveIndex(maxIndex);
      } else if (next > maxIndex) {
        setActiveIndex(0);
      } else {
        setActiveIndex(next);
      }
    },
    [maxIndex, total]
  );

  const handleNext = useCallback(() => {
    goTo(activeIndex + 1);
  }, [activeIndex, goTo]);

  const handlePrev = useCallback(() => {
    goTo(activeIndex - 1);
  }, [activeIndex, goTo]);

  // Auto-play animation with 3-second delay (pauses on hover, drag, or when card is flipped open)
  useEffect(() => {
    if (total <= 1 || isPaused || isDragging || isCardFlipped) return;

    const timer = setInterval(() => {
      setFlippedIndex(null);
      setActiveIndex((prev) => (prev + 1) % total);
    }, 4800);

    return () => clearInterval(timer);
  }, [total, isPaused, isDragging, isCardFlipped, activeIndex]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowRight") {
      event.preventDefault();
      handleNext();
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      handlePrev();
    }
  };

  const handleDragStart = () => {
    setIsDragging(true);
  };

  const handleDragEnd = (
    _event: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo
  ) => {
    setIsDragging(false);
    const swipeThreshold = 40;
    const velocityThreshold = 300;
    const { offset, velocity } = info;

    if (offset.x < -swipeThreshold || velocity.x < -velocityThreshold) {
      handleNext();
    } else if (offset.x > swipeThreshold || velocity.x > velocityThreshold) {
      handlePrev();
    }
  };

  if (total === 0) {
    return (
      <p className="text-center text-sm text-[var(--text-secondary)]">
        Profiles will appear here.
      </p>
    );
  }

  // Calculate card width & gap cleanly across SSR fallback and live container measurements
  const isMeasured = containerWidth > 0;
  const isMobile = isMeasured ? containerWidth < 640 : false;
  const gap = isMobile ? 16 : 24;
  const cardWidth = isMeasured
    ? isMobile
      ? Math.max(272, Math.min(containerWidth - 36, 460))
      : Math.min(containerWidth * 0.78, 780)
    : undefined;

  // Center offset so active card is centered exactly once measured
  const centerOffset = isMeasured && cardWidth ? (containerWidth - cardWidth) / 2 : 0;
  const targetX = isMeasured && cardWidth ? centerOffset - activeIndex * (cardWidth + gap) : 0;

  // Drag boundaries for elastic feedback
  const minX = isMeasured && cardWidth ? centerOffset - maxIndex * (cardWidth + gap) : 0;
  const maxX = centerOffset;

  return (
    <div
      ref={containerRef}
      className="relative w-full overflow-hidden py-7 outline-none select-none group"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onFocus={() => setIsPaused(true)}
      onBlur={() => setIsPaused(false)}
      role="region"
      aria-roledescription="carousel"
      aria-label={`${id} Carousel - Swipe left or right to change, or click cards to view details`}
    >
      {/* Desktop Floating Navigation Chevrons */}
      {total > 1 && (
        <>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handlePrev();
            }}
            aria-label="Previous profile"
            className="hidden md:flex absolute left-4 top-1/2 -translate-y-1/2 z-20 h-11 w-11 items-center justify-center rounded-full border border-[var(--border-default)] bg-[var(--bg-surface)]/90 text-[var(--text-secondary)] hover:text-[var(--text-pure)] hover:border-[var(--border-hover)] hover:bg-[var(--bg-surface-elevated)] backdrop-blur-md shadow-lg shadow-black/15 transition-all opacity-0 group-hover:opacity-100 hover:scale-105 cursor-pointer focus:opacity-100"
          >
            <ChevronLeft size={18} strokeWidth={2.2} />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleNext();
            }}
            aria-label="Next profile"
            className="hidden md:flex absolute right-4 top-1/2 -translate-y-1/2 z-20 h-11 w-11 items-center justify-center rounded-full border border-[var(--border-default)] bg-[var(--bg-surface)]/90 text-[var(--text-secondary)] hover:text-[var(--text-pure)] hover:border-[var(--border-hover)] hover:bg-[var(--bg-surface-elevated)] backdrop-blur-md shadow-lg shadow-black/15 transition-all opacity-0 group-hover:opacity-100 hover:scale-105 cursor-pointer focus:opacity-100"
          >
            <ChevronRight size={18} strokeWidth={2.2} />
          </button>
        </>
      )}

      {/* Animated track with touch & mouse drag swipe */}
      <motion.div
        className="flex items-center cursor-grab active:cursor-grabbing"
        style={{
          touchAction: "pan-y",
          gap: `${gap}px`,
        }}
        drag="x"
        dragConstraints={{
          left: minX,
          right: maxX,
        }}
        dragElastic={0.25}
        onDragStart={handleDragStart}
        onDragEnd={handleDragEnd}
        animate={{
          x: targetX,
        }}
        transition={{
          type: "spring",
          stiffness: 280,
          damping: 28,
          mass: 0.8,
        }}
      >
        {memberList.map((member, index) => {
          const isActive = index === activeIndex;
          return (
            <motion.div
              layout
              key={member.id}
              onClick={() => {
                if (!isActive) goTo(index);
              }}
              style={cardWidth ? { width: `${cardWidth}px` } : undefined}
              className={`shrink-0 transition-all duration-300 ${
                cardWidth ? "" : "w-[calc(100%-2rem)] max-w-[780px] mx-auto"
              } ${
                isActive ? "" : "cursor-pointer"
              }`}
              animate={{
                scale: isActive ? 1 : 0.92,
                opacity: isActive ? 1 : 0.35,
                filter: isActive ? "blur(0px)" : "blur(1.5px)",
              }}
              transition={{
                type: "spring",
                stiffness: 300,
                damping: 30,
              }}
              aria-hidden={!isActive}
            >
              <TeamMemberCard
                member={member}
                prominent={isActive}
                hasGlow={isActive && hasGlow}
                isFlipped={isActive && flippedIndex === index}
                onFlipChange={(flipped) => {
                  if (isActive) {
                    setFlippedIndex(flipped ? index : null);
                  }
                }}
              />
            </motion.div>
          );
        })}
      </motion.div>

      {/* Indicator dots + touch-friendly mobile navigation controls */}
      <div className="mt-5 flex items-center justify-center gap-3 px-4">
        {total > 1 && (
          <button
            type="button"
            onClick={handlePrev}
            aria-label="Previous profile"
            className="md:hidden inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-pure)] hover:border-[var(--border-hover)] transition-colors cursor-pointer"
          >
            <ChevronLeft size={16} />
          </button>
        )}

        <CarouselIndicators
          members={memberList}
          activeIndex={activeIndex}
          onSelect={goTo}
          carouselId={id}
        />

        {total > 1 && (
          <button
            type="button"
            onClick={handleNext}
            aria-label="Next profile"
            className="md:hidden inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-pure)] hover:border-[var(--border-hover)] transition-colors cursor-pointer"
          >
            <ChevronRight size={16} />
          </button>
        )}
      </div>
    </div>
  );
};
