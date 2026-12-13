"use client";

/**
 * Pure solid architectural background layer with dual dot/crosshair drafting matrix,
 * translucent floating geometric halos, and counter-rotating SVG orbit rings (zero CSS gradients).
 */
export function AnimatedBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 overflow-hidden z-0"
    >
      {/* Dual-scale SVG drafting dot + precision crosshair grid */}
      <svg className="absolute inset-0 h-full w-full text-slate-300/65 dark:text-zinc-800/75">
        <defs>
          <pattern
            id="uab-dot-grid"
            width="28"
            height="28"
            patternUnits="userSpaceOnUse"
          >
            <circle cx="1.5" cy="1.5" r="1.15" fill="currentColor" />
          </pattern>
          <pattern
            id="uab-cross-grid"
            width="112"
            height="112"
            patternUnits="userSpaceOnUse"
          >
            <rect width="112" height="112" fill="url(#uab-dot-grid)" />
            <path
              d="M56 52 V60 M52 56 H60"
              stroke="currentColor"
              strokeWidth="1"
              opacity="0.55"
            />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#uab-cross-grid)" />
      </svg>

      {/* Solid translucent floating atmospheric shapes (zero CSS gradients) */}
      <div className="animate-float-slow absolute -top-28 -left-24 h-80 w-80 rounded-full bg-blue-500/12 dark:bg-blue-500/12 blur-3xl" />
      <div className="animate-float-reverse absolute -bottom-28 -right-24 h-96 w-96 rounded-full bg-emerald-500/10 dark:bg-indigo-500/12 blur-3xl" />
      <div className="animate-float-slow absolute top-1/3 right-1/4 h-60 w-60 rounded-full bg-slate-300/35 dark:bg-zinc-800/40 blur-3xl" />

      {/* Center counter-rotating architectural SVG orbital rings */}
      <div className="absolute inset-0 flex items-center justify-center opacity-55 dark:opacity-40">
        <svg
          viewBox="0 0 640 640"
          className="h-[720px] w-[720px] max-w-[96vw] animate-orbit-slow text-slate-300 dark:text-zinc-800"
          fill="none"
        >
          <circle
            cx="320"
            cy="320"
            r="285"
            stroke="currentColor"
            strokeWidth="1"
            strokeDasharray="6 10"
          />
          <circle cx="320" cy="35" r="3.5" fill="currentColor" />
          <circle cx="320" cy="605" r="3.5" fill="currentColor" />
        </svg>
        <svg
          viewBox="0 0 640 640"
          className="absolute h-[500px] w-[500px] max-w-[75vw] animate-orbit-reverse text-blue-500/25 dark:text-blue-400/20"
          fill="none"
        >
          <circle
            cx="320"
            cy="320"
            r="210"
            stroke="currentColor"
            strokeWidth="1"
            strokeDasharray="3 14"
          />
          <circle cx="530" cy="320" r="3" fill="currentColor" />
          <circle cx="110" cy="320" r="3" fill="currentColor" />
        </svg>
      </div>
    </div>
  );
}
