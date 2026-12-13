"use client";

import { useId } from "react";
import { cn } from "@/lib/utils";

interface AnimatedBackdropProps {
  contained?: boolean;
}

/**
 * Pure solid-color architectural background layer with dual isometric/crosshair matrix,
 * multi-hue translucent atmospheric halos, floating kinetic beams, and triple orbital rings
 * (strictly zero CSS gradients).
 */
export function AnimatedBackdrop({ contained = false }: AnimatedBackdropProps) {
  const uid = useId().replace(/:/g, "");
  const dotGridId = `uab-dot-${uid}`;
  const isoGridId = `uab-iso-${uid}`;

  return (
    <div
      aria-hidden="true"
      className={cn(
        "pointer-events-none inset-0 overflow-hidden z-0",
        contained ? "absolute" : "fixed",
      )}
    >
      {/* Layer 1: Architectural Isometric Diamond Lattice + Fine Dot/Crosshair Blueprint */}
      <svg className="absolute inset-0 h-full w-full text-slate-300/70 dark:text-zinc-800/80">
        <defs>
          <pattern
            id={dotGridId}
            width="28"
            height="28"
            patternUnits="userSpaceOnUse"
          >
            <circle cx="1.5" cy="1.5" r="1.1" fill="currentColor" />
          </pattern>
          <pattern
            id={isoGridId}
            width="112"
            height="112"
            patternUnits="userSpaceOnUse"
          >
            <rect width="112" height="112" fill={`url(#${dotGridId})`} />
            <path
              d="M56 0 L112 56 L56 112 L0 56 Z"
              fill="none"
              stroke="currentColor"
              strokeWidth="0.6"
              opacity="0.26"
            />
            <path
              d="M56 51 V61 M51 56 H61"
              stroke="currentColor"
              strokeWidth="1"
              opacity="0.65"
            />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#${isoGridId})`} />
      </svg>

      {/* Layer 2: Multi-Hue Solid Translucent Atmospheric Halos (zero gradients) */}
      <div className="animate-float-slow absolute -top-28 -left-24 h-96 w-96 rounded-full bg-blue-500/18 dark:bg-blue-500/16 blur-3xl" />
      <div className="animate-float-reverse absolute -top-16 right-1/5 h-72 w-72 rounded-full bg-indigo-500/14 dark:bg-indigo-500/16 blur-3xl" />
      <div className="animate-float-reverse absolute -bottom-32 -right-24 h-[26rem] w-[26rem] rounded-full bg-emerald-500/14 dark:bg-emerald-500/14 blur-3xl" />
      <div className="animate-float-slow absolute -bottom-24 left-1/4 h-64 w-64 rounded-full bg-sky-400/15 dark:bg-sky-500/12 blur-3xl" />

      {/* Layer 3: Subtle Diagonal Kinetic Light Beams (solid hairline accents) */}
      <div className="animate-drift-diag absolute top-[18%] left-[12%] h-[2px] w-28 rounded-full bg-blue-500/35 dark:bg-blue-400/30" />
      <div
        className="animate-drift-diag absolute top-[72%] right-[14%] h-[2px] w-24 rounded-full bg-emerald-500/35 dark:bg-emerald-400/30"
        style={{ animationDelay: "-5s" }}
      />
      <div
        className="animate-drift-diag absolute top-[32%] right-[22%] h-[1.5px] w-20 rounded-full bg-indigo-500/30 dark:bg-indigo-400/25"
        style={{ animationDelay: "-8s" }}
      />

      {/* Layer 4: Triple Counter-Rotating Architectural Orbital System & Constellation Nodes */}
      <div className="absolute inset-0 flex items-center justify-center opacity-70 dark:opacity-55">
        {/* Outer Precision Degree Ring */}
        <svg
          viewBox="0 0 720 720"
          className="h-[780px] w-[780px] max-w-[98vw] animate-orbit-slow text-slate-300 dark:text-zinc-800"
          fill="none"
        >
          <circle
            cx="360"
            cy="360"
            r="328"
            stroke="currentColor"
            strokeWidth="1"
            strokeDasharray="2 10"
          />
          <circle
            cx="360"
            cy="360"
            r="306"
            stroke="currentColor"
            strokeWidth="0.8"
            strokeDasharray="18 14"
            opacity="0.6"
          />
          {/* Cardinal orbital beacon nodes */}
          <circle cx="360" cy="32" r="10" fill="currentColor" opacity="0.18" />
          <circle cx="360" cy="32" r="3.5" className="text-blue-500 dark:text-blue-400" fill="currentColor" />
          <circle cx="360" cy="688" r="10" fill="currentColor" opacity="0.18" />
          <circle cx="360" cy="688" r="3.5" className="text-emerald-500 dark:text-emerald-400" fill="currentColor" />
        </svg>

        {/* Middle Active Indigo/Blue Trajectory Ring */}
        <svg
          viewBox="0 0 720 720"
          className="absolute h-[560px] w-[560px] max-w-[80vw] animate-orbit-reverse text-blue-500/30 dark:text-blue-400/25"
          fill="none"
        >
          <circle
            cx="360"
            cy="360"
            r="238"
            stroke="currentColor"
            strokeWidth="1.2"
            strokeDasharray="5 12"
          />
          <path
            d="M360 122 A238 238 0 0 1 566 241"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            opacity="0.7"
          />
          <path
            d="M360 598 A238 238 0 0 1 154 479"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            className="text-emerald-500/45 dark:text-emerald-400/35"
          />
          <circle cx="598" cy="360" r="4" fill="currentColor" />
          <circle cx="122" cy="360" r="4" fill="currentColor" />
        </svg>

        {/* Inner Geometric Diamond Reticle & Pulsing Starlight Vertices */}
        <svg
          viewBox="0 0 720 720"
          className="absolute h-[360px] w-[360px] max-w-[60vw] animate-pulse-soft text-indigo-500/30 dark:text-indigo-400/25"
          fill="none"
        >
          <circle
            cx="360"
            cy="360"
            r="148"
            stroke="currentColor"
            strokeWidth="1"
            strokeDasharray="1 8"
          />
          <polygon
            points="360,212 508,360 360,508 212,360"
            stroke="currentColor"
            strokeWidth="0.9"
            opacity="0.45"
          />
          <circle cx="360" cy="212" r="3" fill="currentColor" />
          <circle cx="508" cy="360" r="3" fill="currentColor" />
          <circle cx="360" cy="508" r="3" fill="currentColor" />
          <circle cx="212" cy="360" r="3" fill="currentColor" />
        </svg>
      </div>
    </div>
  );
}
