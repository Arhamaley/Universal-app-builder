"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Coins, Layers, LogOut, Sparkles } from "lucide-react";
import { STARTER_TEMPLATES } from "@/lib/templates/catalog";

interface ProjectSummary {
  id: string;
  name: string;
  slug: string;
  description: string;
  activeVersionNumber: number;
}

interface WorkspaceSummary {
  id: string;
  name: string;
  planTier: string;
}

interface WorkspaceOverviewResponse {
  workspace: WorkspaceSummary;
  workspaces: WorkspaceSummary[];
  creditBalance: number;
  projects: ProjectSummary[];
  session: {
    email: string;
    name: string;
    role: "owner" | "admin" | "editor" | "viewer";
  };
}

const QUICK_IDEAS = [
  "Build a modern restaurant website with menu and table booking",
  "Build a SaaS landing page with pricing and waitlist",
  "Build an interactive task manager app",
];

export function DashboardClient() {
  const router = useRouter();
  const [overview, setOverview] = useState<WorkspaceOverviewResponse | null>(null);
  const [signedOut, setSignedOut] = useState<boolean>(false);
  const [prompt, setPrompt] = useState<string>("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    const res = await fetch("/api/projects");
    if (res.status === 401) {
      setSignedOut(true);
      setOverview(null);
      return;
    }
    const data = (await res.json()) as WorkspaceOverviewResponse;
    setSignedOut(false);
    setOverview(data);
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/projects")
      .then(async (res) => {
        if (!active) return;
        if (res.status === 401) {
          setSignedOut(true);
          setOverview(null);
          return;
        }
        const data = (await res.json()) as WorkspaceOverviewResponse;
        if (active) {
          setSignedOut(false);
          setOverview(data);
        }
      })
      .catch(() => {
        if (active) setErrorMessage("Could not load workspace.");
      });
    return () => {
      active = false;
    };
  }, []);

  async function handleSwitchWorkspace(workspaceId: string) {
    if (!overview) return;
    setBusyId("switch_ws");
    setErrorMessage(null);
    try {
      const res = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "switch_workspace", workspaceId }),
      });
      if (res.ok) {
        await loadOverview();
      } else {
        const json = (await res.json()) as { error?: string };
        setErrorMessage(json.error ?? "Cannot switch workspace.");
      }
    } finally {
      setBusyId(null);
    }
  }

  async function handleSignOut() {
    await fetch("/api/auth/session", { method: "DELETE" });
    setSignedOut(true);
    setOverview(null);
  }

  async function handleCreateFromPrompt(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = prompt.trim();
    if (cleaned.length < 3) {
      setErrorMessage("Describe the system or website you want to build.");
      return;
    }

    const derivedName =
      cleaned
        .replace(/^(build|create|make|design)\s+(a|an|the)?\s*/i, "")
        .split(/\s+/)
        .slice(0, 4)
        .join(" ")
        .slice(0, 48) || "New System";

    setBusyId("create");
    setErrorMessage(null);
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: derivedName, framework: "static_html" }),
      });
      const data = (await res.json()) as { project?: ProjectSummary; error?: string };
      if (!res.ok || !data.project) {
        setErrorMessage(data.error ?? "Failed to create project.");
        return;
      }
      router.push(
        `/studio?project=${data.project.id}&autoprompt=${encodeURIComponent(cleaned)}`,
      );
    } catch {
      setErrorMessage("Network error creating project.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleCloneTemplate(templateId: string, templateName: string) {
    setBusyId(templateId);
    setErrorMessage(null);
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: `${templateName} Copy`,
          templateId,
          framework: "static_html",
        }),
      });
      const data = (await res.json()) as { project?: ProjectSummary; error?: string };
      if (!res.ok || !data.project) {
        setErrorMessage(data.error ?? "Failed to clone template.");
        return;
      }
      router.push(`/studio?project=${data.project.id}`);
    } catch {
      setErrorMessage("Network error cloning template.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-zinc-950 text-zinc-100">
      {/* Minimal Header */}
      <header className="h-14 border-b border-zinc-900 px-6 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-indigo-600 flex items-center justify-center shrink-0">
            <Layers className="w-3.5 h-3.5 text-white" />
          </div>
          <span className="text-sm font-semibold tracking-tight truncate">
            Universal App Builder
          </span>
          {overview && (
            <select
              aria-label="Workspace"
              value={overview.workspace.id}
              disabled={busyId === "switch_ws"}
              onChange={(e) => handleSwitchWorkspace(e.target.value)}
              className="hidden sm:block bg-zinc-900 border border-zinc-800 text-xs rounded-md px-2 py-1 text-zinc-300"
            >
              {overview.workspaces.map((ws) => (
                <option key={ws.id} value={ws.id}>
                  {ws.name}
                </option>
              ))}
            </select>
          )}
        </div>

        <nav className="flex items-center gap-4 text-xs text-zinc-400">
          {overview ? (
            <>
              <Link href="/team" className="hover:text-zinc-100 hidden sm:inline">
                Team
              </Link>
              <Link href="/security" className="hover:text-zinc-100 hidden sm:inline">
                Security
              </Link>
              <Link
                href="/billing"
                className="inline-flex items-center gap-1.5 text-amber-300 hover:text-amber-200"
              >
                <Coins className="w-3.5 h-3.5" />
                {overview.creditBalance}
              </Link>
              <Link href="/login" className="hover:text-zinc-100">
                {overview.session.name.split(" ")[0]}
              </Link>
              <button
                type="button"
                onClick={handleSignOut}
                title="Sign out"
                className="text-zinc-500 hover:text-zinc-200 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </>
          ) : (
            <Link
              href="/login"
              className="bg-indigo-600 hover:bg-indigo-500 text-white font-medium px-3 py-1.5 rounded-md"
            >
              Sign In
            </Link>
          )}
        </nav>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-6 py-14 space-y-14">
        {signedOut ? (
          <section className="max-w-md mx-auto text-center space-y-4 py-16">
            <h1 className="text-2xl font-semibold">Sign in to start designing</h1>
            <p className="text-sm text-zinc-400">
              Access your saved apps, live builder studio, and workspace credits.
            </p>
            <Link
              href="/login"
              className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold px-4 py-2.5 rounded-lg"
            >
              Continue to Sign In
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </section>
        ) : (
          <>
            {/* Focused Prompt Hero */}
            <section className="text-center space-y-6 max-w-2xl mx-auto">
              <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-zinc-50">
                Design a system inside a system.
              </h1>
              <p className="text-sm text-zinc-400">
                Describe the website or app you want. We generate the files, run it in a safe
                preview, and let you refine or export it.
              </p>

              <form onSubmit={handleCreateFromPrompt} className="space-y-3 text-left">
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-3 focus-within:border-indigo-500/70 transition">
                  <textarea
                    rows={3}
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder="Describe the website or app you want to build..."
                    className="w-full bg-transparent text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none resize-none"
                  />
                  <div className="flex items-center justify-between pt-2 border-t border-zinc-800/70">
                    <span className="text-[11px] text-zinc-500">
                      Generates HTML, CSS &amp; JS with instant live preview
                    </span>
                    <button
                      type="submit"
                      disabled={busyId === "create"}
                      className="inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold px-4 py-2 rounded-lg transition disabled:opacity-50 cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      {busyId === "create" ? "Opening..." : "Build System"}
                    </button>
                  </div>
                </div>
                {errorMessage && <p className="text-xs text-rose-400">{errorMessage}</p>}
              </form>

              <div className="flex flex-wrap items-center justify-center gap-2">
                {QUICK_IDEAS.map((idea) => (
                  <button
                    key={idea}
                    type="button"
                    onClick={() => setPrompt(idea)}
                    className="text-xs px-3 py-1 rounded-full bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-zinc-200 hover:border-zinc-700 cursor-pointer transition"
                  >
                    {idea}
                  </button>
                ))}
              </div>
            </section>

            {/* Recent Projects */}
            {overview && overview.projects.length > 0 && (
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                    Your Systems
                  </h2>
                  <Link href="/studio" className="text-xs text-indigo-400 hover:text-indigo-300">
                    Open Studio
                  </Link>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {overview.projects.slice(0, 6).map((proj) => (
                    <Link
                      key={proj.id}
                      href={`/studio?project=${proj.id}`}
                      className="rounded-xl border border-zinc-800/80 bg-zinc-900/40 p-4 hover:border-zinc-700 transition flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center justify-between text-xs text-zinc-500 mb-1">
                          <span className="truncate font-medium text-zinc-200">{proj.name}</span>
                          <span className="font-mono">v{proj.activeVersionNumber}</span>
                        </div>
                        <p className="text-xs text-zinc-400 line-clamp-1">{proj.description}</p>
                      </div>
                      <span className="text-[11px] text-indigo-400 inline-flex items-center gap-1">
                        Open <ArrowRight className="w-3 h-3" />
                      </span>
                    </Link>
                  ))}
                </div>
              </section>
            )}

            {/* Starter Blueprints */}
            <section className="space-y-3">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                Starter Blueprints
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {STARTER_TEMPLATES.map((tpl) => (
                  <div
                    key={tpl.id}
                    className="rounded-xl border border-zinc-800/80 bg-zinc-900/30 p-4 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-zinc-200 truncate">{tpl.name}</div>
                      <div className="text-xs text-zinc-500 truncate">{tpl.description}</div>
                    </div>
                    <button
                      type="button"
                      disabled={busyId === tpl.id}
                      onClick={() => handleCloneTemplate(tpl.id, tpl.name)}
                      className="shrink-0 text-xs font-medium px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 cursor-pointer"
                    >
                      {busyId === tpl.id ? "..." : "Clone"}
                    </button>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
