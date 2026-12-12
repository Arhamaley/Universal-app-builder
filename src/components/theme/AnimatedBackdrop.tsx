"use client";

/**
 * Pure solid architectural background layer with subtle animated geometric halos,
 * rotating SVG orbit ring, and fine dot grid (zero CSS gradients).
 */
export function AnimatedBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 overflow-hidden z-0"
    >
      {/* Pure SVG architectural dot matrix */}
      <svg className="absolute inset-0 h-full w-full text-slate-300/70 dark:text-zinc-800/80">
        <defs>
          <pattern
            id="uab-dot-grid"
            width="28"
            height="28"
            patternUnits="userSpaceOnUse"
          >
            <circle cx="1.5" cy="1.5" r="1.2" fill="currentColor" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#uab-dot-grid)" />
      </svg>

      {/* Solid translucent floating atmospheric shapes (zero gradients) */}
      <div className="animate-float-slow absolute -top-24 -left-24 h-80 w-80 rounded-full bg-blue-500/10 dark:bg-blue-500/10 blur-3xl" />
      <div className="animate-float-reverse absolute -bottom-28 -right-20 h-96 w-96 rounded-full bg-sky-500/10 dark:bg-indigo-500/10 blur-3xl" />
      <div className="animate-float-slow absolute top-1/3 right-1/4 h-56 w-56 rounded-full bg-slate-300/35 dark:bg-zinc-800/40 blur-3xl" />

      {/* Center subtle rotating architectural SVG rings */}
      <div className="absolute inset-0 flex items-center justify-center opacity-50 dark:opacity-35">
        <svg
          viewBox="0 0 600 600"
          className="h-[680px] w-[680px] max-w-[95vw] animate-orbit-slow text-slate-300 dark:text-zinc-800"
          fill="none"
        >
          <circle
            cx="300"
            cy="300"
            r="260"
            stroke="currentColor"
            strokeWidth="1"
            strokeDasharray="6 10"
          />
          <circle
            cx="300"
            cy="300"
            r="190"
            stroke="currentColor"
            strokeWidth="1"
            strokeDasharray="3 12"
          />
          <circle cx="300" cy="40" r="3.5" fill="currentColor" />
          <circle cx="300" cy="560" r="3.5" fill="currentColor" />
        </svg>
      </div>
    </div>
  );
}
