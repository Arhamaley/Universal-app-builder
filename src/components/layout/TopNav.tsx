"use client";

import Link from "next/link";
import { Coins, Layers, LogOut } from "lucide-react";
import { cn } from "@/lib/utils";

interface TopNavProps {
  activePath: "/" | "/billing" | "/security";
  creditBalance?: number;
  userName?: string;
  signedOut?: boolean;
  onSignOut?: () => void;
}

const NAV_ITEMS: readonly { href: "/" | "/billing" | "/security"; label: string }[] = [
  { href: "/", label: "Create" },
  { href: "/billing", label: "Credits" },
  { href: "/security", label: "Security" },
];

export function TopNav({
  activePath,
  creditBalance,
  userName,
  signedOut,
  onSignOut,
}: TopNavProps) {
  return (
    <header className="sticky top-0 z-20 h-14 border-b border-slate-200 bg-white px-4 sm:px-6 flex items-center justify-between gap-4">
      <Link href="/" className="flex items-center gap-2.5 min-w-0">
        <div className="w-8 h-8 rounded-lg bg-slate-900 flex items-center justify-center shrink-0">
          <Layers className="w-4 h-4 text-white" />
        </div>
        <span className="text-sm font-semibold tracking-tight text-slate-900 truncate">
          Universal App Builder
        </span>
      </Link>

      <nav className="flex items-center gap-1 sm:gap-2 text-xs">
        {NAV_ITEMS.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "px-2.5 py-1.5 rounded-lg transition hidden sm:inline-block",
              activePath === item.href
                ? "bg-slate-100 text-slate-900 font-semibold"
                : "text-slate-600 hover:text-slate-900 hover:bg-slate-50",
            )}
          >
            {item.label}
          </Link>
        ))}

        {!signedOut && typeof creditBalance === "number" && (
          <Link
            href="/billing"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 hover:bg-amber-100 font-medium"
          >
            <Coins className="w-3.5 h-3.5" />
            {creditBalance}
          </Link>
        )}

        {signedOut ? (
          <Link
            href="/login"
            className="bg-slate-900 hover:bg-slate-800 text-white font-medium px-3.5 py-1.5 rounded-lg transition"
          >
            Sign In
          </Link>
        ) : (
          <div className="flex items-center gap-1.5 pl-1">
            <Link
              href="/studio"
              className="bg-blue-600 hover:bg-blue-700 text-white font-medium px-3.5 py-1.5 rounded-lg transition"
            >
              Studio
            </Link>
            {userName && (
              <Link
                href="/login"
                className="hidden sm:inline-block text-slate-600 hover:text-slate-900 px-2 py-1"
              >
                {userName.split(" ")[0]}
              </Link>
            )}
            {onSignOut && (
              <button
                type="button"
                onClick={onSignOut}
                title="Sign out"
                className="p-1.5 text-slate-400 hover:text-slate-800 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </nav>
    </header>
  );
}
