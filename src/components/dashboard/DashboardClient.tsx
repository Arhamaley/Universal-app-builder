"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AppWindow,
  ArrowRight,
  Globe,
  Laptop,
  Loader2,
  Sparkles,
} from "lucide-react";
import { TopNav } from "@/components/layout/TopNav";
import { APP_CLONE_PRESETS } from "@/lib/cloner/presets";
import { cn } from "@/lib/utils";

interface ProjectSummary {
  id: string;
  name: string;
  activeVersionNumber: number;
}

interface WorkspaceOverviewResponse {
  creditBalance: number;
  projects: ProjectSummary[];
  session: {
    email: string;
    name: string;
  };
}

type LandingIntent = "clone" | "generate";
type LandingTarget = "web" | "app";

const SAMPLE_URLS = [
  "https://example.com",
  "https://news.ycombinator.com",
  "https://vercel.com",
];

const WEB_IDEAS = [
  "Architecture studio website with portfolio gallery & booking form",
  "Modern restaurant site with interactive menu, cart, and table reservation",
];

const APP_IDEAS = [
  "Interactive personal budget & expense tracker with categories",
  "Kanban task workspace with status filters and quick card creation",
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

  const [intent, setIntent] = useState<LandingIntent>("clone");
  const [target, setTarget] = useState<LandingTarget>("web");

  const [websiteUrl, setWebsiteUrl] = useState<string>("");
  const [websiteTweaks, setWebsiteTweaks] = useState<string>("");
  const [websiteCloneMode, setWebsiteCloneMode] = useState<"ai" | "blueprint">("ai");

  const [selectedPresetId, setSelectedPresetId] = useState<string>(APP_CLONE_PRESETS[0].id);
  const [appTarget, setAppTarget] = useState<string>(APP_CLONE_PRESETS[0].name);
  const [appTweaks, setAppTweaks] = useState<string>("");

  const [prompt, setPrompt] = useState<string>("");

  const [busy, setBusy] = useState<boolean>(false);
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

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
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!busy) return;
    const timer = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [busy]);

  async function handleSignOut() {
    await fetch("/api/auth/session", { method: "DELETE" });
    setSignedOut(true);
    setOverview(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage(null);

    if (signedOut) {
      router.push("/login?next=/");
      return;
    }

    if (intent === "clone" && target === "web") {
      const normalized = normalizeHttpUrl(websiteUrl);
      if (!normalized) {
        setErrorMessage("Paste a website URL to clone (for example https://stripe.com).");
        return;
      }

      setBusy(true);
      setElapsedSec(0);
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
        if (res.status === 401) {
          router.push("/login?next=/");
          return;
        }
        const data = (await res.json()) as { project?: ProjectSummary; error?: string };
        if (!res.ok || !data.project) {
          setErrorMessage(data.error ?? "Could not clone that website URL.");
          return;
        }
        router.push(`/studio?project=${data.project.id}`);
      } catch {
        setErrorMessage("Network error while cloning website.");
      } finally {
        setBusy(false);
      }
      return;
    }

    if (intent === "clone" && target === "app") {
      const cleanedTarget = appTarget.trim();
      if (cleanedTarget.length < 2) {
        setErrorMessage("Pick an app preset or enter an app name / URL to clone.");
        return;
      }

      setBusy(true);
      setElapsedSec(0);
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
        if (res.status === 401) {
          router.push("/login?next=/");
          return;
        }
        const data = (await res.json()) as { project?: ProjectSummary; error?: string };
        if (!res.ok || !data.project) {
          setErrorMessage(data.error ?? "Could not clone that app.");
          return;
        }
        router.push(`/studio?project=${data.project.id}`);
      } catch {
        setErrorMessage("Network error while cloning app.");
      } finally {
        setBusy(false);
      }
      return;
    }

    const cleanedPrompt = prompt.trim();
    if (cleanedPrompt.length < 3) {
      setErrorMessage(`Describe the ${target === "app" ? "app" : "website"} you want to generate.`);
      return;
    }

    const prefixedPrompt =
      target === "app"
        ? `Build a complete interactive web application: ${cleanedPrompt}`
        : `Build a complete interactive responsive website: ${cleanedPrompt}`;

    const derivedName =
      cleanedPrompt
        .replace(/^(build|create|make|design|generate)\s+(a|an|the)?\s*/i, "")
        .split(/\s+/)
        .slice(0, 4)
        .join(" ")
        .slice(0, 48) || (target === "app" ? "Generated App" : "Generated Website");

    setBusy(true);
    setElapsedSec(0);
    try {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: derivedName, framework: "static_html" }),
      });
      if (res.status === 401) {
        router.push("/login?next=/");
        return;
      }
      const data = (await res.json()) as { project?: ProjectSummary; error?: string };
      if (!res.ok || !data.project) {
        setErrorMessage(data.error ?? "Failed to start project.");
        return;
      }
      router.push(
        `/studio?project=${data.project.id}&autoprompt=${encodeURIComponent(prefixedPrompt)}`,
      );
    } catch {
      setErrorMessage("Network error creating project.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-zinc-950 text-slate-900 dark:text-zinc-100">
      <TopNav
        activePath="/"
        creditBalance={overview?.creditBalance}
        userName={overview?.session.name}
        signedOut={signedOut}
        onSignOut={handleSignOut}
      />

      <main className="flex-1 flex flex-col items-center justify-center px-4 py-12">
        <div className="w-full max-w-2xl space-y-6">
          <div className="text-center space-y-2.5">
            <span className="inline-block text-[11px] font-semibold uppercase tracking-wider px-3 py-1 rounded-full bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-slate-600 dark:text-zinc-400">
              Website &amp; App Studio
            </span>
            <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900 dark:text-zinc-50">
              What do you want to clone or generate?
            </h1>
            <p className="text-sm text-slate-500 dark:text-zinc-400 max-w-lg mx-auto">
              Choose whether to clone an existing link or app, or generate something brand new from a prompt.
            </p>
          </div>

          <form
            onSubmit={handleSubmit}
            className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-sm p-5 sm:p-6 space-y-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-zinc-800">
              <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => {
                    setIntent("clone");
                    setErrorMessage(null);
                  }}
                  className={cn(
                    "px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer",
                    intent === "clone"
                      ? "bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-950 shadow-xs"
                      : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100",
                  )}
                >
                  Clone Existing
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIntent("generate");
                    setErrorMessage(null);
                  }}
                  className={cn(
                    "px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer",
                    intent === "generate"
                      ? "bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-950 shadow-xs"
                      : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100",
                  )}
                >
                  Generate New
                </button>
              </div>

              <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => {
                    setTarget("web");
                    setErrorMessage(null);
                  }}
                  className={cn(
                    "inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer",
                    target === "web"
                      ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 border border-slate-200 dark:border-zinc-700 shadow-xs"
                      : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100",
                  )}
                >
                  <Globe className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                  Web (URL)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTarget("app");
                    setErrorMessage(null);
                  }}
                  className={cn(
                    "inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer",
                    target === "app"
                      ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 border border-slate-200 dark:border-zinc-700 shadow-xs"
                      : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100",
                  )}
                >
                  <AppWindow className="w-3.5 h-3.5 text-slate-900 dark:text-zinc-100" />
                  App
                </button>
              </div>
            </div>

            {intent === "clone" && target === "web" && (
              <div className="space-y-3.5">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block">
                    Paste Website Link (URL)
                  </label>
                  <input
                    type="text"
                    value={websiteUrl}
                    onChange={(e) => setWebsiteUrl(e.target.value)}
                    placeholder="https://stripe.com"
                    className="w-full rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-blue-600 focus:bg-white dark:focus:bg-zinc-950 transition"
                  />
                </div>

                <input
                  type="text"
                  value={websiteTweaks}
                  onChange={(e) => setWebsiteTweaks(e.target.value)}
                  placeholder="Optional edits (e.g. change brand name to StudioOne, clean light theme)"
                  className="w-full rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 px-3.5 py-2 text-xs text-slate-800 dark:text-zinc-200 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-blue-600 focus:bg-white dark:focus:bg-zinc-950 transition"
                />

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-slate-400 dark:text-zinc-500">Sample URLs:</span>
                    {SAMPLE_URLS.map((sample) => (
                      <button
                        key={sample}
                        type="button"
                        onClick={() => setWebsiteUrl(sample)}
                        className="text-[11px] px-2.5 py-1 rounded-md bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-300 cursor-pointer transition"
                      >
                        {sample.replace("https://", "")}
                      </button>
                    ))}
                  </div>

                  <div className="inline-flex rounded-lg bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setWebsiteCloneMode("ai")}
                      className={cn(
                        "px-2.5 py-1 rounded-md cursor-pointer transition",
                        websiteCloneMode === "ai"
                          ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 font-medium shadow-xs"
                          : "text-slate-500 dark:text-zinc-400",
                      )}
                    >
                      AI Full Replica
                    </button>
                    <button
                      type="button"
                      onClick={() => setWebsiteCloneMode("blueprint")}
                      className={cn(
                        "px-2.5 py-1 rounded-md cursor-pointer transition",
                        websiteCloneMode === "blueprint"
                          ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 font-medium shadow-xs"
                          : "text-slate-500 dark:text-zinc-400",
                      )}
                    >
                      Fast Structure
                    </button>
                  </div>
                </div>
              </div>
            )}

            {intent === "clone" && target === "app" && (
              <div className="space-y-3.5">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block">
                    Select an App Preset or Type Any App / URL
                  </label>
                  <div className="flex flex-wrap gap-1.5 pb-1">
                    {APP_CLONE_PRESETS.map((preset) => {
                      const active =
                        selectedPresetId === preset.id && appTarget === preset.name;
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
                              ? "border-slate-900 dark:border-zinc-100 bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-950 font-medium"
                              : "border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800",
                          )}
                        >
                          {preset.name}
                        </button>
                      );
                    })}
                  </div>
                  <input
                    type="text"
                    value={appTarget}
                    onChange={(e) => setAppTarget(e.target.value)}
                    placeholder="Spotify Music Player, Trello, Uber UI, or https://..."
                    className="w-full rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-blue-600 focus:bg-white dark:focus:bg-zinc-950 transition"
                  />
                </div>

                <input
                  type="text"
                  value={appTweaks}
                  onChange={(e) => setAppTweaks(e.target.value)}
                  placeholder="Optional features to include (e.g. search bar, CSV export)"
                  className="w-full rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 px-3.5 py-2 text-xs text-slate-800 dark:text-zinc-200 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-blue-600 focus:bg-white dark:focus:bg-zinc-950 transition"
                />
              </div>
            )}

            {intent === "generate" && (
              <div className="space-y-3">
                <label className="text-xs font-medium text-slate-700 dark:text-zinc-300 block">
                  {target === "app"
                    ? "Describe the interactive app you want to generate"
                    : "Describe the website you want to generate"}
                </label>
                <textarea
                  rows={3}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder={
                    target === "app"
                      ? "e.g. Build an interactive invoice & client billing tracker with status filters..."
                      : "e.g. Build a modern bakery website with menu sections, about page, and order form..."
                  }
                  className="w-full rounded-xl bg-slate-50 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 p-3.5 text-sm text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-blue-600 focus:bg-white dark:focus:bg-zinc-950 resize-none transition"
                />
                <div className="flex flex-wrap gap-1.5">
                  {(target === "app" ? APP_IDEAS : WEB_IDEAS).map((idea) => (
                    <button
                      key={idea}
                      type="button"
                      onClick={() => setPrompt(idea)}
                      className="text-[11px] px-2.5 py-1 rounded-md bg-slate-100 dark:bg-zinc-800 hover:bg-slate-200 dark:hover:bg-zinc-700 text-slate-700 dark:text-zinc-300 cursor-pointer transition text-left"
                    >
                      {idea}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {errorMessage && (
              <p className="text-xs text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-lg px-3 py-2">
                {errorMessage}
              </p>
            )}

            <div className="pt-2 border-t border-slate-100 dark:border-zinc-800 flex items-center justify-between gap-3">
              <span className="text-xs text-slate-400 dark:text-zinc-500">
                {intent === "clone"
                  ? "Recreates layout & interactive controls"
                  : "Builds complete HTML, CSS & JS preview"}
              </span>

              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold px-5 py-2.5 rounded-xl transition disabled:opacity-50 cursor-pointer"
              >
                {busy ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Working ({elapsedSec}s)...
                  </>
                ) : intent === "clone" ? (
                  <>
                    {target === "web" ? (
                      <Globe className="w-3.5 h-3.5" />
                    ) : (
                      <AppWindow className="w-3.5 h-3.5" />
                    )}
                    {target === "web" ? "Clone Website" : "Clone App"}
                  </>
                ) : (
                  <>
                    {target === "app" ? (
                      <Laptop className="w-3.5 h-3.5" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    {target === "app" ? "Generate App" : "Generate Website"}
                  </>
                )}
              </button>
            </div>
          </form>

          {overview && overview.projects.length > 0 && (
            <div className="text-center">
              <Link
                href="/studio"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 transition"
              >
                Open your {overview.projects.length} saved project
                {overview.projects.length === 1 ? "" : "s"} in Studio
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
