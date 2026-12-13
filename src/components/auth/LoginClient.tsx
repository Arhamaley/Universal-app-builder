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
import { AnimatedBackdrop } from "@/components/theme/AnimatedBackdrop";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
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
    <div className="relative min-h-screen overflow-hidden bg-slate-50 dark:bg-zinc-950 text-slate-900 dark:text-zinc-100 flex flex-col items-center justify-center p-6">
      <AnimatedBackdrop />
      <div className="relative z-10 w-full max-w-md space-y-5 animate-enter-up">
        <div className="flex items-center justify-between">
          <Link href={currentSession ? "/" : "/login"} className="flex items-center gap-2.5 group">
            <div className="w-9 h-9 rounded-xl bg-slate-900 dark:bg-zinc-100 flex items-center justify-center transition-transform duration-300 group-hover:scale-105 group-hover:-rotate-3 shadow-xs">
              <Layers className="w-4 h-4 text-white dark:text-zinc-950" />
            </div>
            <div>
              <div className="font-semibold text-sm tracking-tight text-slate-900 dark:text-zinc-100">
                Universal App Builder
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                Account &amp; Studio Access
              </div>
            </div>
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            {currentSession && (
              <Link
                href="/"
                className="inline-flex items-center gap-1 text-xs text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-zinc-100 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 transition"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Landing
              </Link>
            )}
          </div>
        </div>

        {/* Active Session Banner */}
        {currentSession && (
          <div className="animate-enter-up rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 flex items-center justify-between gap-3 shadow-xs">
            <div className="min-w-0">
              <div className="text-xs font-medium text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" />
                Signed in as {currentSession.name}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                {currentSession.email}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Link
                href="/"
                className="inline-flex items-center gap-1 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 rounded-lg transition active:scale-[0.98]"
              >
                Continue
                <ArrowRight className="w-3 h-3" />
              </Link>
              <button
                type="button"
                disabled={busy}
                onClick={handleSignOut}
                title="Sign out"
                className="p-1.5 rounded-lg border border-slate-200 dark:border-zinc-800 text-slate-500 dark:text-zinc-400 hover:text-rose-600 cursor-pointer transition"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Primary Auth Card */}
        <div className="overflow-hidden rounded-3xl border border-slate-200/90 dark:border-zinc-800 bg-white/90 dark:bg-zinc-900/90 backdrop-blur-xl shadow-2xl transition-all duration-300 hover:border-slate-300 dark:hover:border-zinc-700">
          <div className="h-1 w-full bg-blue-600 dark:bg-blue-500" />
          <div className="p-6 sm:p-7 space-y-5">
            <div className="grid grid-cols-2 p-1 rounded-2xl bg-slate-100/90 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => {
                setMode("signin");
                setError(null);
              }}
              className={cn(
                "py-1.5 text-xs font-semibold rounded-lg transition cursor-pointer",
                mode === "signin"
                  ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-xs"
                  : "text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100",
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
                "py-1.5 text-xs font-semibold rounded-lg transition cursor-pointer",
                mode === "register"
                  ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-xs"
                  : "text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100",
              )}
            >
              Create Account
            </button>
          </div>

          <div className="space-y-1">
            <h1 className="text-lg font-semibold text-slate-900 dark:text-zinc-100">
              {mode === "signin" ? "Welcome back" : "Create your account"}
            </h1>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              {mode === "signin"
                ? "Sign in to save, clone, and deploy your projects."
                : "New accounts include 100 free starter credits."}
            </p>
          </div>

          <form onSubmit={handleAuthSubmit} className="space-y-3.5">
            {mode === "register" && (
              <label className="block space-y-1 text-xs">
                <span className="text-slate-700 dark:text-zinc-300 font-medium">Full Name</span>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex Rivera"
                  className="w-full rounded-lg bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 px-3 py-2 text-sm text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-600 focus:outline-none focus:border-blue-600 focus:bg-white dark:focus:bg-zinc-950"
                />
              </label>
            )}

            <label className="block space-y-1 text-xs">
              <span className="text-slate-700 dark:text-zinc-300 font-medium">Email</span>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="w-full rounded-lg bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 px-3 py-2 text-sm text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-600 focus:outline-none focus:border-blue-600 focus:bg-white dark:focus:bg-zinc-950"
              />
            </label>

            <label className="block space-y-1 text-xs">
              <span className="text-slate-700 dark:text-zinc-300 font-medium">Password</span>
              <input
                type="password"
                required
                minLength={mode === "register" ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={
                  mode === "register"
                    ? "8+ chars with upper, lower, and number/symbol"
                    : "Enter password"
                }
                className="w-full rounded-lg bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 px-3 py-2 text-sm text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-600 focus:outline-none focus:border-blue-600 focus:bg-white dark:focus:bg-zinc-950"
              />
            </label>

            {error && (
              <p className="text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-lg px-3 py-2">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs font-semibold text-white shadow-sm transition active:scale-[0.98] disabled:opacity-50 cursor-pointer"
            >
              {mode === "register" ? (
                <UserPlus className="w-4 h-4" />
              ) : (
                <LogIn className="w-4 h-4" />
              )}
              {busy
                ? "Please wait..."
                : mode === "register"
                  ? "Create Account"
                  : "Sign In"}
            </button>
          </form>

          <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-zinc-400 pt-1">
            <Lock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>Passwords hashed with scrypt; HTTP-only HMAC sessions.</span>
          </div>
          </div>
        </div>

        {/* Instant Demo Access */}
        {demoEnabled && (
          <div className="animate-enter-up-delay rounded-2xl border border-slate-200/90 dark:border-zinc-800 bg-white/85 dark:bg-zinc-900/85 backdrop-blur-xl p-4 space-y-3 shadow-lg transition-all duration-300 hover:border-slate-300 dark:hover:border-zinc-700">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-800 dark:text-zinc-200 inline-flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Quick Demo Access
              </span>
              {workspaces.length > 0 && (
                <select
                  aria-label="Demo account"
                  value={demoWorkspaceId}
                  onChange={(e) => setDemoWorkspaceId(e.target.value)}
                  className="bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 rounded-md px-2 py-1 text-[11px] text-slate-700 dark:text-zinc-300 max-w-[190px]"
                >
                  {workspaces.map((ws) => (
                    <option key={ws.id} value={ws.id}>
                      {ws.name}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={() => handleDemoPreset("owner")}
              className="w-full py-2 px-3 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 hover:bg-slate-100 dark:hover:bg-zinc-800 text-xs font-medium text-slate-900 dark:text-zinc-100 cursor-pointer transition"
            >
              Continue with Instant Demo Account
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
