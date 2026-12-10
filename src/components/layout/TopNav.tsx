"use client";

import Link from "next/link";
import { Coins, Layers, LogOut } from "lucide-react";
import { cn } from "@/lib/utils";

interface WorkspaceOption {
  id: string;
  name: string;
}

interface TopNavProps {
  activePath: "/" | "/billing" | "/team" | "/security";
  workspaceName?: string;
  workspaces?: WorkspaceOption[];
  selectedWorkspaceId?: string;
  onSwitchWorkspace?: (workspaceId: string) => void;
  switchingWorkspace?: boolean;
  creditBalance?: number;
  userName?: string;
  signedOut?: boolean;
  onSignOut?: () => void;
}

const NAV_ITEMS: readonly { href: "/" | "/team" | "/billing" | "/security"; label: string }[] = [
  { href: "/", label: "Home" },
  { href: "/team", label: "Team" },
  { href: "/billing", label: "Billing" },
  { href: "/security", label: "Security" },
];

export function TopNav({
  activePath,
  workspaces,
  selectedWorkspaceId,
  onSwitchWorkspace,
  switchingWorkspace,
  creditBalance,
  userName,
  signedOut,
  onSignOut,
}: TopNavProps) {
  return (
    <header className="sticky top-0 z-20 h-14 border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-4">
      <div className="flex items-center gap-3 min-w-0">
        <Link href="/" className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center shrink-0">
            <Layers className="w-4 h-4 text-white" />
          </div>
          <span className="text-sm font-semibold tracking-tight text-zinc-100 truncate">
            Universal App Builder
          </span>
        </Link>

        {workspaces && workspaces.length > 0 && selectedWorkspaceId && onSwitchWorkspace && (
          <select
            aria-label="Workspace"
            value={selectedWorkspaceId}
            disabled={switchingWorkspace}
            onChange={(e) => onSwitchWorkspace(e.target.value)}
            className="hidden md:block bg-zinc-900 border border-zinc-800 text-xs rounded-lg px-2.5 py-1.5 text-zinc-300 focus:outline-none focus:border-indigo-500"
          >
            {workspaces.map((ws) => (
              <option key={ws.id} value={ws.id}>
                {ws.name}
              </option>
            ))}
          </select>
        )}
      </div>

      <nav className="flex items-center gap-1 sm:gap-2 text-xs">
        {NAV_ITEMS.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "px-2.5 py-1.5 rounded-lg transition hidden sm:inline-block",
              activePath === item.href
                ? "bg-zinc-800 text-zinc-100 font-medium"
                : "text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900",
            )}
          >
            {item.label}
          </Link>
        ))}

        {!signedOut && typeof creditBalance === "number" && (
          <Link
            href="/billing"
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-300 hover:bg-amber-500/15 font-medium"
          >
            <Coins className="w-3.5 h-3.5" />
            {creditBalance}
          </Link>
        )}

        {signedOut ? (
          <Link
            href="/login"
            className="bg-indigo-600 hover:bg-indigo-500 text-white font-medium px-3 py-1.5 rounded-lg"
          >
            Sign In
          </Link>
        ) : (
          <div className="flex items-center gap-1.5 pl-1">
            <Link
              href="/studio"
              className="bg-indigo-600 hover:bg-indigo-500 text-white font-medium px-3 py-1.5 rounded-lg"
            >
              Studio
            </Link>
            {userName && (
              <Link
                href="/login"
                className="hidden sm:inline-block text-zinc-400 hover:text-zinc-100 px-2 py-1"
              >
                {userName.split(" ")[0]}
              </Link>
            )}
            {onSignOut && (
              <button
                type="button"
                onClick={onSignOut}
                title="Sign out"
                className="p-1.5 text-zinc-500 hover:text-zinc-200 cursor-pointer"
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
