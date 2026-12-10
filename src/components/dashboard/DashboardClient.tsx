"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AppWindow,
  ArrowRight,
  Globe,
  Loader2,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { TopNav } from "@/components/layout/TopNav";
import { APP_CLONE_PRESETS } from "@/lib/cloner/presets";
import { STARTER_TEMPLATES } from "@/lib/templates/catalog";
import { cn } from "@/lib/utils";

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

const SAMPLE_URLS = [
  "https://example.com",
  "https://news.ycombinator.com",
  "https://vercel.com",
];

const QUICK_IDEAS = [
  "Restaurant website with menu and table booking",
  "SaaS landing page with pricing toggle & waitlist",
  "Interactive personal finance & expense tracker",
];

function normalizeHttpUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function DashboardClient() {
  const router = useRouter();
  const [overview, setOverview] = useState<WorkspaceOverviewResponse | null>(null);
  const [signedOut, setSignedOut] = useState<boolean>(false);

  // Box 1: Website URL Cloner state
  const [websiteUrl, setWebsiteUrl] = useState<string>("");
  const [websiteTweaks, setWebsiteTweaks] = useState<string>("");
  const [websiteCloneMode, setWebsiteCloneMode] = useState<"ai" | "blueprint">("ai");

  // Box 2: App Cloner state
  const [selectedPresetId, setSelectedPresetId] = useState<string>(APP_CLONE_PRESETS[0].id);
  const [appTarget, setAppTarget] = useState<string>(APP_CLONE_PRESETS[0].name);
  const [appTweaks, setAppTweaks] = useState<string>("");

  // Box 3: Prompt Builder state
  const [prompt, setPrompt] = useState<string>("");

  // Projects list filter & delete confirmation
  const [projectQuery, setProjectQuery] = useState<string>("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [elapsedSec, setElapsedSec] = useState<number>(0);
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

  useEffect(() => {
    if (busyAction !== "clone_website" && busyAction !== "clone_app") {
      return;
    }
    const timer = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [busyAction]);

  const filteredProjects = useMemo(() => {
    const list = overview?.projects ?? [];
    const q = projectQuery.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q),
    );
  }, [overview?.projects, projectQuery]);

  async function handleSwitchWorkspace(workspaceId: string) {
    if (!overview) return;
    setBusyAction("switch_ws");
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
      setBusyAction(null);
    }
  }

  async function handleSignOut() {
    await fetch("/api/auth/session", { method: "DELETE" });
    setSignedOut(true);
    setOverview(null);
  }

  async function handleCloneWebsite(e: React.FormEvent) {
    e.preventDefault();
    const normalized = normalizeHttpUrl(websiteUrl);
    if (!normalized) {
      setErrorMessage("Paste a website URL first (e.g. https://example.com).");
      return;
    }

    setBusyAction("clone_website");
    setElapsedSec(0);
    setErrorMessage(null);
    try {
      const res = await fetch("/api/projects/quick-clone", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "website",
          url: normalized,
          mode: websiteCloneMode,
          customInstruction: websiteTweaks.trim() || undefined,
        }),
      });
      const data = (await res.json()) as { project?: ProjectSummary; error?: string };
      if (!res.ok || !data.project) {
        setErrorMessage(data.error ?? "Could not clone that website URL.");
        return;
      }
      router.push(`/studio?project=${data.project.id}`);
    } catch {
      setErrorMessage("Network error while cloning website.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleCloneApp(e: React.FormEvent) {
    e.preventDefault();
    const cleanedTarget = appTarget.trim();
    if (cleanedTarget.length < 2) {
      setErrorMessage("Choose an app preset or type the app you want to clone.");
      return;
    }

    setBusyAction("clone_app");
    setElapsedSec(0);
    setErrorMessage(null);
    try {
      const matchedPreset = APP_CLONE_PRESETS.find((p) => p.name === cleanedTarget);
      const res = await fetch("/api/projects/quick-clone", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "app",
          appTarget: cleanedTarget,
          presetId: matchedPreset?.id,
          customInstruction: appTweaks.trim() || undefined,
        }),
      });
      const data = (await res.json()) as { project?: ProjectSummary; error?: string };
      if (!res.ok || !data.project) {
        setErrorMessage(data.error ?? "Could not clone that app.");
        return;
      }
      router.push(`/studio?project=${data.project.id}`);
    } catch {
      setErrorMessage("Network error while cloning app.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleCreateFromPrompt(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = prompt.trim();
    if (cleaned.length < 3) {
      setErrorMessage("Describe the website or app you want to build.");
      return;
    }

    const derivedName =
      cleaned
        .replace(/^(build|create|make|design)\s+(a|an|the)?\s*/i, "")
        .split(/\s+/)
        .slice(0, 4)
        .join(" ")
        .slice(0, 48) || "New Project";

    setBusyAction("create_prompt");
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
      setBusyAction(null);
    }
  }

  async function handleCloneTemplate(templateId: string, templateName: string) {
    setBusyAction(templateId);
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
      setErrorMessage("Network error creating template.");
    } finally {
      setBusyAction(null);
    }
  }

  async function handleDeleteProject(projectId: string) {
    setBusyAction(`delete_${projectId}`);
    setErrorMessage(null);
    try {
      const res = await fetch(`/api/projects/${projectId}`, { method: "DELETE" });
      if (!res.ok) {
        const json = (await res.json()) as { error?: string };
        setErrorMessage(json.error ?? "Delete not allowed.");
        return;
      }
      setConfirmDeleteId(null);
      await loadOverview();
    } finally {
      setBusyAction(null);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-zinc-950 text-zinc-100">
      <TopNav
        activePath="/"
        workspaces={overview?.workspaces}
        selectedWorkspaceId={overview?.workspace.id}
        onSwitchWorkspace={handleSwitchWorkspace}
        switchingWorkspace={busyAction === "switch_ws"}
        creditBalance={overview?.creditBalance}
        userName={overview?.session.name}
        signedOut={signedOut}
        onSignOut={handleSignOut}
      />

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-10 space-y-10">
        {signedOut ? (
          <section className="max-w-md mx-auto text-center space-y-4 py-20">
            <h1 className="text-2xl font-semibold">Sign in to start cloning &amp; building</h1>
            <p className="text-sm text-zinc-400">
              Clone any public website or interactive app, customize it in live preview, and export.
            </p>
            <Link
              href="/login"
              className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold px-5 py-2.5 rounded-lg"
            >
              Continue to Sign In
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </section>
        ) : (
          <>
            {/* Simple Clear Intro */}
            <section className="text-center space-y-2 max-w-2xl mx-auto">
              <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-zinc-50">
                Clone websites &amp; apps in one click.
              </h1>
              <p className="text-sm text-zinc-400">
                Paste a website link, pick an app to clone, or describe a new idea. Edit everything in live preview.
              </p>
            </section>

            {errorMessage && (
              <div className="rounded-xl border border-rose-800/70 bg-rose-950/40 px-4 py-2.5 text-xs text-rose-200 text-center">
                {errorMessage}
              </div>
            )}

            {/* Two Separate Cloner Boxes Side-by-Side */}
            <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Box 1: Website URL Cloner */}
              <form
                onSubmit={handleCloneWebsite}
                className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-4">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-500/25 flex items-center justify-center shrink-0">
                      <Globe className="w-4 h-4 text-sky-400" />
                    </div>
                    <div>
                      <h2 className="text-base font-semibold text-zinc-100">Clone a Website</h2>
                      <p className="text-xs text-zinc-400">
                        Paste any public link to clone its interface and working controls.
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <input
                      type="text"
                      value={websiteUrl}
                      onChange={(e) => setWebsiteUrl(e.target.value)}
                      placeholder="Paste website URL (e.g. https://stripe.com)"
                      className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3.5 py-2.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-sky-500"
                    />
                    <input
                      type="text"
                      value={websiteTweaks}
                      onChange={(e) => setWebsiteTweaks(e.target.value)}
                      placeholder="Optional changes (e.g. brand name, dark theme)"
                      className="w-full rounded-xl bg-zinc-950 border border-zinc-800/80 px-3.5 py-2 text-xs text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-zinc-500 mr-1">Try:</span>
                    {SAMPLE_URLS.map((sample) => (
                      <button
                        key={sample}
                        type="button"
                        onClick={() => setWebsiteUrl(sample)}
                        className="text-[11px] px-2 py-0.5 rounded-md bg-zinc-950 border border-zinc-800 text-zinc-400 hover:text-zinc-200 cursor-pointer"
                      >
                        {sample.replace("https://", "")}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-2 border-t border-zinc-800/70 flex items-center justify-between gap-2">
                  <div className="inline-flex rounded-lg bg-zinc-950 border border-zinc-800 p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setWebsiteCloneMode("ai")}
                      className={cn(
                        "px-2 py-1 rounded-md cursor-pointer transition",
                        websiteCloneMode === "ai"
                          ? "bg-zinc-800 text-zinc-100 font-medium"
                          : "text-zinc-500",
                      )}
                    >
                      AI Full Clone
                    </button>
                    <button
                      type="button"
                      onClick={() => setWebsiteCloneMode("blueprint")}
                      className={cn(
                        "px-2 py-1 rounded-md cursor-pointer transition",
                        websiteCloneMode === "blueprint"
                          ? "bg-zinc-800 text-zinc-100 font-medium"
                          : "text-zinc-500",
                      )}
                    >
                      Fast Structure
                    </button>
                  </div>

                  <button
                    type="submit"
                    disabled={busyAction !== null}
                    className="inline-flex items-center gap-1.5 bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold px-4 py-2 rounded-lg transition disabled:opacity-50 cursor-pointer"
                  >
                    {busyAction === "clone_website" ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Cloning ({elapsedSec}s)...
                      </>
                    ) : (
                      <>
                        <Globe className="w-3.5 h-3.5" />
                        Clone Website
                      </>
                    )}
                  </button>
                </div>
              </form>

              {/* Box 2: Dedicated App Cloner */}
              <form
                onSubmit={handleCloneApp}
                className="rounded-2xl border border-zinc-800 bg-zinc-900/50 p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-4">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-indigo-500/15 border border-indigo-500/25 flex items-center justify-center shrink-0">
                      <AppWindow className="w-4 h-4 text-indigo-400" />
                    </div>
                    <div>
                      <h2 className="text-base font-semibold text-zinc-100">Clone an App</h2>
                      <p className="text-xs text-zinc-400">
                        Pick a popular app or type/paste an app to recreate its working UI.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {APP_CLONE_PRESETS.map((preset) => {
                      const active = selectedPresetId === preset.id && appTarget === preset.name;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() => {
                            setSelectedPresetId(preset.id);
                            setAppTarget(preset.name);
                          }}
                          className={cn(
                            "text-[11px] px-2.5 py-1 rounded-lg border cursor-pointer transition",
                            active
                              ? "border-indigo-500 bg-indigo-600/20 text-indigo-200 font-medium"
                              : "border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200",
                          )}
                        >
                          {preset.name}
                        </button>
                      );
                    })}
                  </div>

                  <div className="space-y-2.5">
                    <input
                      type="text"
                      value={appTarget}
                      onChange={(e) => setAppTarget(e.target.value)}
                      placeholder="App name or URL (e.g. Uber rider UI, Trello, https://...)"
                      className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3.5 py-2.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-indigo-500"
                    />
                    <input
                      type="text"
                      value={appTweaks}
                      onChange={(e) => setAppTweaks(e.target.value)}
                      placeholder="Optional features (e.g. add export CSV, green accent)"
                      className="w-full rounded-xl bg-zinc-950 border border-zinc-800/80 px-3.5 py-2 text-xs text-zinc-200 placeholder:text-zinc-600 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                </div>

                <div className="pt-2 border-t border-zinc-800/70 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-zinc-500">
                    Generates working interactive app
                  </span>
                  <button
                    type="submit"
                    disabled={busyAction !== null}
                    className="inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold px-4 py-2 rounded-lg transition disabled:opacity-50 cursor-pointer"
                  >
                    {busyAction === "clone_app" ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Cloning ({elapsedSec}s)...
                      </>
                    ) : (
                      <>
                        <AppWindow className="w-3.5 h-3.5" />
                        Clone App
                      </>
                    )}
                  </button>
                </div>
              </form>
            </section>

            {/* Box 3: Build New From Idea */}
            <section className="rounded-2xl border border-zinc-800/80 bg-zinc-900/30 p-5 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-zinc-100 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  Build a New System From Scratch
                </h2>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_IDEAS.map((idea) => (
                    <button
                      key={idea}
                      type="button"
                      onClick={() => setPrompt(idea)}
                      className="text-[11px] px-2.5 py-0.5 rounded-full bg-zinc-950 border border-zinc-800 text-zinc-400 hover:text-zinc-200 cursor-pointer"
                    >
                      {idea}
                    </button>
                  ))}
                </div>
              </div>

              <form onSubmit={handleCreateFromPrompt} className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="Describe any custom website or app you want to create..."
                  className="flex-1 rounded-xl bg-zinc-950 border border-zinc-800 px-3.5 py-2.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-indigo-500"
                />
                <button
                  type="submit"
                  disabled={busyAction !== null}
                  className="inline-flex items-center justify-center gap-1.5 bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold px-4 py-2.5 rounded-xl transition disabled:opacity-50 cursor-pointer shrink-0"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {busyAction === "create_prompt" ? "Opening..." : "Build Project"}
                </button>
              </form>
            </section>

            {/* Saved Projects */}
            {overview && overview.projects.length > 0 && (
              <section className="space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                    Your Projects ({overview.projects.length})
                  </h2>
                  <div className="relative w-full sm:w-64">
                    <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={projectQuery}
                      onChange={(e) => setProjectQuery(e.target.value)}
                      placeholder="Filter projects..."
                      className="w-full rounded-lg bg-zinc-900 border border-zinc-800 pl-8 pr-3 py-1.5 text-xs text-zinc-200 placeholder:text-zinc-500 focus:outline-none focus:border-zinc-700"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {filteredProjects.slice(0, 9).map((proj) => (
                    <div
                      key={proj.id}
                      className="rounded-xl border border-zinc-800/80 bg-zinc-900/40 p-4 hover:border-zinc-700 transition flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 text-xs mb-1">
                          <Link
                            href={`/studio?project=${proj.id}`}
                            className="truncate font-semibold text-zinc-100 hover:text-indigo-300"
                          >
                            {proj.name}
                          </Link>
                          <span className="font-mono text-[11px] text-zinc-500 shrink-0">
                            v{proj.activeVersionNumber}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-400 line-clamp-2">{proj.description}</p>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-zinc-800/60">
                        <Link
                          href={`/studio?project=${proj.id}`}
                          className="text-xs text-indigo-400 hover:text-indigo-300 inline-flex items-center gap-1 font-medium"
                        >
                          Open Studio
                          <ArrowRight className="w-3 h-3" />
                        </Link>

                        {confirmDeleteId === proj.id ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={busyAction === `delete_${proj.id}`}
                              onClick={() => handleDeleteProject(proj.id)}
                              className="text-[11px] bg-rose-600 text-white px-2 py-0.5 rounded cursor-pointer"
                            >
                              Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="text-[11px] text-zinc-500 hover:text-zinc-300 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(proj.id)}
                            title="Delete project"
                            className="p-1 text-zinc-600 hover:text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Quick Starter Templates */}
            <section className="space-y-3">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                Ready-Made Templates
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {STARTER_TEMPLATES.map((tpl) => (
                  <div
                    key={tpl.id}
                    className="rounded-xl border border-zinc-800/80 bg-zinc-900/25 p-4 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-zinc-200 truncate">{tpl.name}</div>
                      <div className="text-xs text-zinc-500 truncate">{tpl.description}</div>
                    </div>
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => handleCloneTemplate(tpl.id, tpl.name)}
                      className="shrink-0 text-xs font-medium px-3 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 cursor-pointer"
                    >
                      {busyAction === tpl.id ? "..." : "Use"}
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
