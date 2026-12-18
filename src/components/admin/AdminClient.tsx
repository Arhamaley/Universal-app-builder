"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  ArrowLeft,
  CheckCircle2,
  Database,
  KeyRound,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Users,
} from "lucide-react";
import { AnimatedBackdrop } from "@/components/theme/AnimatedBackdrop";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { formatPlanLabel } from "@/lib/billing/plans";
import { scanFilesForSecrets } from "@/lib/preview/bundler";

interface AdminSessionState {
  authenticated: boolean;
  email: string;
  name: string;
  isAdmin: boolean;
  keyConfigured: boolean;
}

interface AdminOverviewData {
  health: {
    storageMode: string;
    databaseConfigured: boolean;
    databaseConnected: boolean;
    aiMode: string;
    aiConfigured: boolean;
    aiModel: string;
  };
  stats: {
    users: number;
    workspaces: number;
    projects: number;
    versions: number;
    aiRuns: number;
    auditLogs: number;
  };
  users: Array<{
    id: string;
    name: string;
    email: string;
    planTier: string;
    creditBalance: number;
    projectCount: number;
    createdAt: string;
  }>;
  auditLogs: Array<{
    id: string;
    action: string;
    summary: string;
    actorEmail: string;
    workspaceName: string;
    createdAt: string;
  }>;
}

const SECURITY_CONTROLS = [
  "Sandboxed preview iframe (no same-origin access)",
  "Content-Security-Policy & X-Frame-Options: DENY",
  "CSRF same-origin enforcement on API mutations",
  "Scrypt salted password hashing & HMAC HTTP-only sessions",
  "SSRF + DNS rebinding protection on URL cloning",
  "Sliding-window rate limiting & permission controls",
];

export function AdminClient() {
  const router = useRouter();
  const [sessionState, setSessionState] = useState<AdminSessionState | null>(null);
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [accessKey, setAccessKey] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);
  const [unlocking, setUnlocking] = useState(false);

  // Moved security diagnostic tools
  const [testUrl, setTestUrl] = useState("http://169.254.169.254/latest/meta-data");
  const [urlResult, setUrlResult] = useState<string | null>(null);
  const [sampleCode, setSampleCode] = useState(
    'const key = "AIzaSyDemoLeakCheck1234567890123456";',
  );

  const loadOverview = useCallback(async () => {
    const res = await fetch("/api/admin/overview");
    if (res.ok) {
      setOverview((await res.json()) as AdminOverviewData);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/session")
      .then(async (res) => {
        if (!active) return;
        if (res.status === 401) {
          router.replace("/login?next=/admin");
          return;
        }
        const data = (await res.json()) as AdminSessionState;
        if (!active) return;
        setSessionState(data);
        if (data.isAdmin) {
          await loadOverview();
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [loadOverview, router]);

  async function handleUnlock(e: React.FormEvent) {
    e.preventDefault();
    setAuthError(null);
    setUnlocking(true);
    try {
      const res = await fetch("/api/admin/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accessKey }),
      });
      const data = (await res.json()) as { isAdmin?: boolean; error?: string };
      if (!res.ok || !data.isAdmin) {
        setAuthError(data.error ?? "Invalid Admin Access Key.");
      } else {
        setAccessKey("");
        setSessionState((prev) => (prev ? { ...prev, isAdmin: true } : prev));
        await loadOverview();
      }
    } catch {
      setAuthError("Unable to verify Admin Access Key.");
    } finally {
      setUnlocking(false);
    }
  }

  async function handleLockAdmin() {
    await fetch("/api/admin/session", { method: "DELETE" });
    setOverview(null);
    setSessionState((prev) => (prev ? { ...prev, isAdmin: false } : prev));
  }

  async function handleTestSsrf(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/projects/validate-url", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: testUrl }),
    });
    const data = (await res.json()) as {
      valid?: boolean;
      normalizedUrl?: string;
      error?: string;
    };
    setUrlResult(
      res.ok && data.valid
        ? `Allowed: ${data.normalizedUrl}`
        : `Blocked: ${data.error ?? "Rejected"}`,
    );
  }

  const secrets = scanFilesForSecrets([
    { path: "snippet.ts", language: "ts", content: sampleCode },
  ]);

  return (
    <div className="relative min-h-screen overflow-hidden bg-slate-50 dark:bg-zinc-950 text-slate-900 dark:text-zinc-100">
      <AnimatedBackdrop />

      <header className="relative z-20 min-h-14 border-b border-slate-200/80 dark:border-zinc-800/80 bg-white/85 dark:bg-zinc-950/85 backdrop-blur-md px-3 sm:px-6 py-2 sm:py-0 flex items-center justify-between gap-2 sm:gap-4">
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 px-2 sm:px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-900 transition shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Back to App</span>
            <span className="sm:hidden">Back</span>
          </Link>
          <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-900 dark:text-zinc-100 truncate">
            <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="truncate">Admin Control Panel</span>
          </span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <ThemeToggle />
          {sessionState?.isAdmin && (
            <button
              type="button"
              onClick={handleLockAdmin}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-slate-100 dark:hover:bg-zinc-800 text-xs font-medium cursor-pointer transition"
            >
              <Lock className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Lock Admin</span>
              <span className="sm:hidden">Lock</span>
            </button>
          )}
        </div>
      </header>

      <main className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {!sessionState ? (
          <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 text-center text-xs text-slate-500 dark:text-zinc-400">
            Checking admin authorization...
          </div>
        ) : !sessionState.isAdmin ? (
          <section className="max-w-md mx-auto rounded-2xl border border-slate-200/90 dark:border-zinc-800 bg-white/95 dark:bg-zinc-900/95 backdrop-blur-md p-6 shadow-md space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-950 flex items-center justify-center shrink-0">
                <KeyRound className="w-5 h-5" />
              </div>
              <div>
                <h1 className="text-base font-semibold text-slate-900 dark:text-zinc-100">
                  Admin Authentication
                </h1>
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  Restricted area for security diagnostics, system telemetry, and user oversight.
                </p>
              </div>
            </div>

            {authError && (
              <div className="rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
                <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                <span>{authError}</span>
              </div>
            )}

            <form onSubmit={handleUnlock} className="space-y-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block">
                  Admin Access Key
                </label>
                <input
                  type="password"
                  required
                  value={accessKey}
                  onChange={(e) => setAccessKey(e.target.value)}
                  placeholder="Enter server ADMIN_ACCESS_KEY..."
                  className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 px-3 py-2.5 text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-blue-600"
                />
              </div>
              <button
                type="submit"
                disabled={unlocking}
                className="w-full py-2.5 rounded-xl bg-slate-900 dark:bg-zinc-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-zinc-950 text-xs font-semibold cursor-pointer disabled:opacity-50 transition"
              >
                {unlocking ? "Verifying..." : "Unlock Admin Panel"}
              </button>
            </form>
          </section>
        ) : (
          <div className="space-y-6 animate-enter-up">
            {/* System Health & Telemetry */}
            <section className="rounded-2xl border border-slate-200/90 dark:border-zinc-800 bg-white/95 dark:bg-zinc-900/95 p-5 flex flex-wrap items-center justify-between gap-4 shadow-xs">
              <div className="space-y-1">
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500 flex items-center gap-1.5">
                  <Database className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  Internal System Diagnostics
                </div>
                <div className="text-sm font-medium text-slate-900 dark:text-zinc-100">
                  {overview
                    ? `Storage: ${overview.health.storageMode} (${overview.health.databaseConnected ? "Connected" : "Offline"}) • AI: ${overview.health.aiModel}`
                    : "Loading system diagnostics..."}
                </div>
              </div>
              <span className="text-xs font-mono px-2.5 py-1 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300">
                Signed in as {sessionState.email}
              </span>
            </section>

            {/* Platform Counts */}
            {overview && (
              <section className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
                {[
                  { label: "Users", val: overview.stats.users },
                  { label: "Workspaces", val: overview.stats.workspaces },
                  { label: "Projects", val: overview.stats.projects },
                  { label: "Versions", val: overview.stats.versions },
                  { label: "AI Runs", val: overview.stats.aiRuns },
                  { label: "Audit Logs", val: overview.stats.auditLogs },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3.5 shadow-xs"
                  >
                    <div className="text-[10px] uppercase tracking-wider text-slate-400 dark:text-zinc-500 font-semibold">
                      {stat.label}
                    </div>
                    <div className="text-xl font-semibold text-slate-900 dark:text-zinc-100 mt-1">
                      {stat.val}
                    </div>
                  </div>
                ))}
              </section>
            )}

            {/* Security Controls Checklist */}
            <section className="rounded-2xl border border-slate-200/90 dark:border-zinc-800 bg-white/95 dark:bg-zinc-900/95 p-5 space-y-3 shadow-xs">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                Active Security Architecture
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {SECURITY_CONTROLS.map((item) => (
                  <div
                    key={item}
                    className="text-xs text-slate-700 dark:text-zinc-300 flex items-center gap-2"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            </section>

            {/* Security Testing Tools (Moved from public UI) */}
            <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <form
                onSubmit={handleTestSsrf}
                className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-2.5 shadow-xs"
              >
                <div className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                  SSRF URL Protection Check
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={testUrl}
                    onChange={(e) => setTestUrl(e.target.value)}
                    className="flex-1 rounded-lg bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 px-2.5 py-1.5 text-xs font-mono text-slate-900 dark:text-zinc-100"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-xs font-medium text-white cursor-pointer"
                  >
                    Test
                  </button>
                </div>
                {urlResult && (
                  <p className="text-xs text-amber-700 dark:text-amber-300">{urlResult}</p>
                )}
              </form>

              <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-2.5 shadow-xs">
                <div className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                  Export Secret Leak Scanner
                </div>
                <input
                  type="text"
                  value={sampleCode}
                  onChange={(e) => setSampleCode(e.target.value)}
                  className="w-full rounded-lg bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 px-2.5 py-1.5 text-xs font-mono text-slate-900 dark:text-zinc-100"
                />
                <p
                  className={
                    secrets.length > 0
                      ? "text-xs text-rose-600 dark:text-rose-400 font-medium"
                      : "text-xs text-emerald-700 dark:text-emerald-400 font-medium"
                  }
                >
                  {secrets.length > 0 ? `Blocked: ${secrets[0]?.secretType}` : "Clean"}
                </p>
              </div>
            </section>

            {/* Users & Audit Logs */}
            {overview && (
              <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-3 shadow-xs">
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5" />
                    Registered Accounts ({overview.users.length})
                  </div>
                  <div className="space-y-2 max-h-80 overflow-y-auto">
                    {overview.users.map((u) => (
                      <div
                        key={u.id}
                        className="flex items-center justify-between gap-3 text-xs py-2 border-b border-slate-100 dark:border-zinc-800 last:border-0"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900 dark:text-zinc-100 truncate">
                            {u.name}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                            {u.email}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300">
                            {formatPlanLabel(u.planTier)}
                          </span>
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                            {u.creditBalance} cr · {u.projectCount} proj
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 space-y-3 shadow-xs">
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500 flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5" />
                    System &amp; Security Audit Log
                  </div>
                  <div className="space-y-2 max-h-80 overflow-y-auto">
                    {overview.auditLogs.map((log) => (
                      <div
                        key={log.id}
                        className="text-xs py-2 border-b border-slate-100 dark:border-zinc-800 last:border-0"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-blue-700 dark:text-blue-400">
                            {log.action}
                          </span>
                          <span className="text-[10px] text-slate-400 dark:text-zinc-500 truncate">
                            {log.actorEmail}
                          </span>
                        </div>
                        <div className="text-slate-600 dark:text-zinc-400 mt-0.5">
                          {log.summary}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
