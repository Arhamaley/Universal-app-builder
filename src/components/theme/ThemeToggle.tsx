"use client";

import { Moon, Sun } from "lucide-react";
import { useAppTheme } from "./ThemeProvider";

export function ThemeToggle() {
  const { theme, toggleTheme } = useAppTheme();

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label="Toggle light or dark theme"
      title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-slate-50 dark:hover:bg-zinc-800 text-xs font-medium text-slate-700 dark:text-zinc-200 cursor-pointer transition shrink-0"
    >
      <Moon className="w-3.5 h-3.5 text-slate-600 block dark:hidden" />
      <Sun className="w-3.5 h-3.5 text-amber-400 hidden dark:block" />
      <span className="hidden sm:inline dark:hidden">Dark</span>
      <span className="hidden sm:dark:inline">Light</span>
    </button>
  );
}
