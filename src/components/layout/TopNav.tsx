"use client";

import { useState } from "react";
import Link from "next/link";
import { Coins, Crown, Layers, LogOut, Menu, X } from "lucide-react";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { isProPlanTier } from "@/lib/billing/plans";
import { cn } from "@/lib/utils";

interface TopNavProps {
  activePath: "/" | "/billing";
  creditBalance?: number;
  planTier?: string;
  userName?: string;
  signedOut?: boolean;
  onSignOut?: () => void;
}

const NAV_ITEMS: readonly { href: "/" | "/billing"; label: string }[] = [
  { href: "/", label: "Create" },
  { href: "/billing", label: "Credits" },
];

export function TopNav({
  activePath,
  creditBalance,
  planTier,
  userName,
  signedOut,
  onSignOut,
}: TopNavProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const isPro = isProPlanTier(planTier);

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200/80 dark:border-zinc-800/80 bg-white/90 dark:bg-zinc-950/90 backdrop-blur-md">
      <div className="h-14 px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4">
        <Link href="/" className="flex items-center gap-2 sm:gap-2.5 min-w-0 group">
          <div className="w-8 h-8 rounded-xl bg-slate-900 dark:bg-zinc-100 flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-105 group-hover:-rotate-3 shadow-xs">
            <Layers className="w-4 h-4 text-white dark:text-zinc-950" />
          </div>
          <span className="text-xs sm:text-sm font-semibold tracking-tight text-slate-900 dark:text-zinc-100 truncate">
            Universal App Builder
          </span>
        </Link>

        <nav className="flex items-center gap-1.5 sm:gap-2 text-xs shrink-0">
          <div className="hidden sm:flex items-center gap-0.5 rounded-full bg-slate-100/90 dark:bg-zinc-900/90 border border-slate-200/80 dark:border-zinc-800 p-0.5">
            {NAV_ITEMS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "px-3 py-1 rounded-full transition-all duration-200",
                  activePath === item.href
                    ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 font-semibold shadow-xs"
                    : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100",
                )}
              >
                {item.label}
              </Link>
            ))}
          </div>

          {!signedOut && planTier && (
            <Link
              href="/billing"
              className={cn(
                "hidden md:inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition",
                isPro
                  ? "bg-blue-50 dark:bg-blue-950/60 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300"
                  : "bg-slate-100 dark:bg-zinc-900 border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400",
              )}
            >
              <Crown className="w-3 h-3" />
              {isPro ? (planTier === "pro_6m" ? "PRO 6M" : "PRO") : "Go Pro · $10"}
            </Link>
          )}

          {!signedOut && typeof creditBalance === "number" && (
            <Link
              href="/billing"
              className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/50 border border-amber-200/80 dark:border-amber-800/60 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50 font-mono font-medium transition"
            >
              <Coins className="w-3.5 h-3.5 shrink-0" />
              <span>{creditBalance}</span>
            </Link>
          )}

          <ThemeToggle />

          {signedOut ? (
            <Link
              href="/login"
              className="bg-slate-900 dark:bg-zinc-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-zinc-950 font-semibold px-3 py-1.5 rounded-xl transition active:scale-[0.98]"
            >
              Sign In
            </Link>
          ) : (
            <div className="flex items-center gap-1.5">
              <Link
                href="/studio"
                className="bg-blue-600 hover:bg-blue-700 text-white font-semibold px-2.5 sm:px-3.5 py-1.5 rounded-xl shadow-xs transition active:scale-[0.98]"
              >
                Studio
              </Link>

              {userName && (
                <Link
                  href="/login"
                  className="hidden md:inline-block text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 px-2 py-1 font-medium"
                >
                  {userName.split(" ")[0]}
                </Link>
              )}

              {onSignOut && (
                <button
                  type="button"
                  onClick={onSignOut}
                  title="Sign out"
                  aria-label="Sign out"
                  className="hidden sm:inline-flex p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 dark:text-zinc-500 dark:hover:text-zinc-200 dark:hover:bg-zinc-900 cursor-pointer transition"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              )}

              <button
                type="button"
                onClick={() => setMobileMenuOpen((prev) => !prev)}
                aria-label={mobileMenuOpen ? "Close menu" : "Open navigation menu"}
                aria-expanded={mobileMenuOpen}
                className="sm:hidden p-1.5 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900 text-slate-700 dark:text-zinc-200 cursor-pointer"
              >
                {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
              </button>
            </div>
          )}
        </nav>
      </div>

      {/* Responsive Mobile Navigation Drawer */}
      {mobileMenuOpen && !signedOut && (
        <div className="sm:hidden border-t border-slate-200/80 dark:border-zinc-800/80 bg-white dark:bg-zinc-950 px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5">
            {NAV_ITEMS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className={cn(
                  "px-3 py-1.5 rounded-lg border transition",
                  activePath === item.href
                    ? "bg-slate-900 dark:bg-zinc-100 border-slate-900 dark:border-zinc-100 text-white dark:text-zinc-950 font-semibold"
                    : "bg-slate-50 dark:bg-zinc-900 border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-300",
                )}
              >
                {item.label}
              </Link>
            ))}
            {planTier && (
              <Link
                href="/billing"
                onClick={() => setMobileMenuOpen(false)}
                className={cn(
                  "inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border font-semibold",
                  isPro
                    ? "bg-blue-50 dark:bg-blue-950/60 border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300"
                    : "bg-slate-50 dark:bg-zinc-900 border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-200",
                )}
              >
                <Crown className="w-3 h-3" />
                {isPro ? (planTier === "pro_6m" ? "PRO 6M" : "PRO") : "Go Pro · $10"}
              </Link>
            )}
          </div>

          <div className="flex items-center gap-2 ml-auto">
            {userName && (
              <Link
                href="/login"
                onClick={() => setMobileMenuOpen(false)}
                className="text-slate-600 dark:text-zinc-300 font-medium px-2 py-1"
              >
                {userName.split(" ")[0]}
              </Link>
            )}
            {onSignOut && (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onSignOut();
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-zinc-800 text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-900 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
