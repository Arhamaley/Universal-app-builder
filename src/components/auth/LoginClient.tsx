"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Layers,
  Lock,
  LogIn,
  LogOut,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { WorkspaceRole } from "@/lib/validation/project";

interface WorkspaceOption {
  id: string;
  name: string;
  planTier: string;
}

interface SessionInfo {
  userId: string;
  email: string;
  name: string;
  workspaceId: string;
  role: WorkspaceRole;
  isDefaultDemo?: boolean;
}

export function LoginClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next") || "/";

  const [mode, setMode] = useState<"signin" | "register">("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [workspaces, setWorkspaces] = useState<WorkspaceOption[]>([]);
  const [demoWorkspaceId, setDemoWorkspaceId] = useState("ws_demo");
  const [demoEnabled, setDemoEnabled] = useState(true);
  const [currentSession, setCurrentSession] = useState<SessionInfo | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/session")
      .then((res) => res.json())
      .then(
        (data: {
          authenticated?: boolean;
          demoEnabled?: boolean;
          session?: SessionInfo | null;
          workspaces?: WorkspaceOption[];
        }) => {
          if (!active) return;
          if (data.workspaces?.length) {
            setWorkspaces(data.workspaces);
            setDemoWorkspaceId(data.session?.workspaceId ?? data.workspaces[0].id);
          }
          if (typeof data.demoEnabled === "boolean") {
            setDemoEnabled(data.demoEnabled);
          }
          setCurrentSession(data.session ?? null);
        },
      )
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  async function handleAuthSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const payload =
        mode === "register"
          ? { action: "register", name, email, password }
          : { action: "signin", email, password };

      const res = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Authentication failed.");
        return;
      }
      router.push(nextPath);
      router.refresh();
    } catch {
      setError("Network error during authentication.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDemoPreset(preset: "owner" | "editor" | "viewer") {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "demo_access",
          preset,
          workspaceId: demoWorkspaceId,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Demo login failed.");
        return;
      }
      router.push(nextPath);
      router.refresh();
    } catch {
      setError("Network error during demo login.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSignOut() {
    setBusy(true);
    try {
      await fetch("/api/auth/session", { method: "DELETE" });
      setCurrentSession(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-md space-y-5">
        <div className="flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 flex items-center justify-center shadow-lg shadow-indigo-950/50">
              <Layers className="w-4 h-4 text-white" />
            </div>
            <div>
              <div className="font-semibold text-sm tracking-tight">Universal App Builder</div>
              <div className="text-[11px] text-zinc-500">Workspace & Studio Access</div>
            </div>
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-zinc-200 px-2.5 py-1.5 rounded-md border border-zinc-800"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Home
          </Link>
        </div>

        {/* Active Session Banner */}
        {currentSession && (
          <div className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-xs font-medium text-emerald-400 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" />
                Signed in as {currentSession.name} ({currentSession.role})
              </div>
              <div className="text-[11px] text-zinc-400 truncate mt-0.5">
                {currentSession.email}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Link
                href="/studio"
                className="inline-flex items-center gap-1 text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white px-2.5 py-1.5 rounded-md"
              >
                Studio
                <ArrowRight className="w-3 h-3" />
              </Link>
              <button
                type="button"
                disabled={busy}
                onClick={handleSignOut}
                title="Sign out"
                className="p-1.5 rounded-md border border-zinc-800 text-zinc-400 hover:text-rose-400 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Primary Auth Card */}
        <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-6 space-y-5 shadow-2xl">
          <div className="grid grid-cols-2 p-1 rounded-lg bg-zinc-950 border border-zinc-800">
            <button
              type="button"
              onClick={() => {
                setMode("signin");
                setError(null);
              }}
              className={cn(
                "py-1.5 text-xs font-semibold rounded-md transition cursor-pointer",
                mode === "signin"
                  ? "bg-indigo-600 text-white"
                  : "text-zinc-400 hover:text-zinc-200",
              )}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("register");
                setError(null);
              }}
              className={cn(
                "py-1.5 text-xs font-semibold rounded-md transition cursor-pointer",
                mode === "register"
                  ? "bg-indigo-600 text-white"
                  : "text-zinc-400 hover:text-zinc-200",
              )}
            >
              Create Account
            </button>
          </div>

          <div className="space-y-1">
            <h1 className="text-lg font-semibold">
              {mode === "signin" ? "Welcome back" : "Create your builder account"}
            </h1>
            <p className="text-xs text-zinc-400">
              {mode === "signin"
                ? "Sign in with your verified email and password."
                : "New accounts get an isolated workspace and 100 free starter credits."}
            </p>
          </div>

          <form onSubmit={handleAuthSubmit} className="space-y-3.5">
            {mode === "register" && (
              <label className="block space-y-1 text-xs">
                <span className="text-zinc-300 font-medium">Full Name</span>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
              </label>
            )}

            <label className="block space-y-1 text-xs">
              <span className="text-zinc-300 font-medium">Work Email</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </label>

            <label className="block space-y-1 text-xs">
              <span className="text-zinc-300 font-medium">Password</span>
              <input
                type="password"
                required
                minLength={mode === "register" ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === "register" ? "At least 8 characters" : "Enter password"}
                className="w-full rounded-lg bg-zinc-950 border border-zinc-800 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:ring-1 focus:ring-indigo-500"
              />
            </label>

            {error && (
              <p className="text-xs text-rose-300 bg-rose-950/40 border border-rose-800/70 rounded-lg px-3 py-2">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white transition disabled:opacity-50 cursor-pointer"
            >
              {mode === "register" ? (
                <UserPlus className="w-4 h-4" />
              ) : (
                <LogIn className="w-4 h-4" />
              )}
              {busy
                ? "Please wait..."
                : mode === "register"
                  ? "Create Account & Workspace"
                  : "Sign In"}
            </button>
          </form>

          <div className="flex items-center gap-2 text-[11px] text-zinc-500 pt-1">
            <Lock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>Passwords hashed with scrypt; sessions protected by HMAC HTTP-only cookies.</span>
          </div>
        </div>

        {/* Compact Demo Role Access */}
        {demoEnabled && (
          <div className="rounded-xl border border-zinc-800/80 bg-zinc-900/30 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-zinc-300">Quick Demo Access</span>
              {workspaces.length > 0 && (
                <select
                  aria-label="Demo workspace"
                  value={demoWorkspaceId}
                  onChange={(e) => setDemoWorkspaceId(e.target.value)}
                  className="bg-zinc-950 border border-zinc-800 rounded-md px-2 py-1 text-[11px] text-zinc-300 max-w-[190px]"
                >
                  {workspaces.map((ws) => (
                    <option key={ws.id} value={ws.id}>
                      {ws.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleDemoPreset("owner")}
                className="py-1.5 px-2 rounded-lg border border-zinc-800 bg-zinc-950 hover:border-indigo-500/70 text-[11px] font-medium text-indigo-300 cursor-pointer"
              >
                Demo Owner
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleDemoPreset("editor")}
                className="py-1.5 px-2 rounded-lg border border-zinc-800 bg-zinc-950 hover:border-emerald-500/70 text-[11px] font-medium text-emerald-300 cursor-pointer"
              >
                Demo Editor
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleDemoPreset("viewer")}
                className="py-1.5 px-2 rounded-lg border border-zinc-800 bg-zinc-950 hover:border-amber-500/70 text-[11px] font-medium text-amber-300 cursor-pointer"
              >
                Demo Viewer
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
