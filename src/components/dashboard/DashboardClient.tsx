"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Globe, Smartphone, Sparkles } from "lucide-react";
import { TopNav } from "@/components/layout/TopNav";
import { AnimatedBackdrop } from "@/components/theme/AnimatedBackdrop";

interface ProjectSummary {
  id: string;
  name: string;
  activeVersionNumber: number;
}

interface WorkspaceOverviewResponse {
  workspace: {
    id: string;
    name: string;
    planTier: string;
  };
  creditBalance: number;
  projects: ProjectSummary[];
  session: {
    email: string;
    name: string;
  };
}

export function DashboardClient() {
  const router = useRouter();
  const [overview, setOverview] = useState<WorkspaceOverviewResponse | null>(null);
  const [signedOut, setSignedOut] = useState<boolean>(false);
  const [navigatingTo, setNavigatingTo] = useState<"app" | "website" | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/projects")
      .then(async (res) => {
        if (!active) return;
        if (res.status === 401) {
          setSignedOut(true);
          router.replace("/login");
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
  }, [router]);

  async function handleSignOut() {
    await fetch("/api/auth/session", { method: "DELETE" });
    router.replace("/login");
    router.refresh();
  }

  function handleSelectTarget(target: "app" | "website") {
    setNavigatingTo(target);
    router.push(`/studio?type=${target}`);
  }

  const latestProject = overview?.projects[0] ?? null;

  return (
    <div className="relative min-h-screen overflow-hidden bg-slate-50 dark:bg-zinc-950 text-slate-900 dark:text-zinc-100 flex flex-col">
      <AnimatedBackdrop />

      <div className="relative z-20">
        <TopNav
          activePath="/"
          creditBalance={overview?.creditBalance}
          planTier={overview?.workspace?.planTier}
          userName={overview?.session.name}
          signedOut={signedOut}
          onSignOut={handleSignOut}
        />
      </div>

      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 py-12">
        <div className="w-full max-w-3xl space-y-9 text-center">
          {/* Header */}
          <div className="animate-enter-up space-y-3.5">
            <div className="inline-flex items-center gap-2 rounded-full border border-slate-200/90 dark:border-zinc-800 bg-white/90 dark:bg-zinc-900/90 backdrop-blur-md px-4 py-1.5 text-xs font-medium text-slate-600 dark:text-zinc-300 shadow-xs">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <Sparkles className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>AI Cloning &amp; Generation Studio</span>
            </div>

            <h1 className="text-3xl sm:text-5xl font-semibold tracking-tight leading-[1.1] text-slate-900 dark:text-zinc-100">
              What do you want to clone or generate?
            </h1>
            <p className="text-sm sm:text-base text-slate-500 dark:text-zinc-400 max-w-xl mx-auto">
              Pick App or Website to launch your live workspace with rapid prompt synthesis, URL cloning, and real-time preview.
            </p>
          </div>

          {/* Two Primary Icon Cards */}
          <div className="animate-enter-up-delay grid grid-cols-1 sm:grid-cols-2 gap-6 max-w-2xl mx-auto">
            {/* App Icon Card */}
            <button
              type="button"
              onClick={() => handleSelectTarget("app")}
              disabled={navigatingTo !== null}
              aria-label="App - Clone or generate an interactive app"
              className="group relative overflow-hidden rounded-3xl border border-slate-200/90 dark:border-zinc-800 bg-white/90 dark:bg-zinc-900/90 backdrop-blur-md p-8 text-center shadow-lg transition-all duration-300 ease-out hover:-translate-y-2 hover:border-blue-600 dark:hover:border-blue-500 hover:shadow-2xl active:scale-[0.98] cursor-pointer disabled:opacity-70 flex flex-col items-center"
            >
              <div className="absolute top-0 inset-x-0 h-1 bg-blue-600 dark:bg-blue-500 opacity-85 group-hover:opacity-100 transition-opacity" />
              <div className="relative mx-auto w-24 h-24 rounded-2xl bg-slate-100/90 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 ring-4 ring-slate-100/70 dark:ring-zinc-900 flex items-center justify-center mb-6 transition-all duration-300 ease-out group-hover:scale-110 group-hover:-rotate-3 group-hover:bg-blue-600 group-hover:border-blue-600 group-hover:ring-blue-100 dark:group-hover:bg-blue-600 dark:group-hover:border-blue-500 dark:group-hover:ring-blue-950/60 shadow-xs">
                <Smartphone className="w-11 h-11 text-slate-800 dark:text-zinc-100 transition-colors duration-300 group-hover:text-white" />
              </div>

              <div className="flex items-center justify-center gap-2">
                <span className="text-xl font-semibold tracking-tight text-slate-900 dark:text-zinc-100">
                  App
                </span>
                <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800">
                  Interactive
                </span>
              </div>
              <p className="mt-2.5 text-xs text-slate-500 dark:text-zinc-400 leading-relaxed max-w-[230px]">
                SaaS dashboards, productivity tools, AI utilities &amp; app clones
              </p>

              <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5 text-[10px] font-medium text-slate-500 dark:text-zinc-400">
                <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-zinc-950 border border-slate-200/80 dark:border-zinc-800">
                  Interactive UI
                </span>
                <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-zinc-950 border border-slate-200/80 dark:border-zinc-800">
                  App Presets
                </span>
                <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-zinc-950 border border-slate-200/80 dark:border-zinc-800">
                  ZIP Export
                </span>
              </div>

              <div className="mt-6 w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-950 px-5 py-2.5 text-xs font-semibold transition-all duration-300 group-hover:bg-blue-600 group-hover:text-white dark:group-hover:bg-blue-500 dark:group-hover:text-white">
                <span>{navigatingTo === "app" ? "Opening Studio..." : "Open App Studio"}</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform duration-300 group-hover:translate-x-1" />
              </div>
            </button>

            {/* Website Icon Card */}
            <button
              type="button"
              onClick={() => handleSelectTarget("website")}
              disabled={navigatingTo !== null}
              aria-label="Website - Clone a live URL or generate a website"
              className="group relative overflow-hidden rounded-3xl border border-slate-200/90 dark:border-zinc-800 bg-white/90 dark:bg-zinc-900/90 backdrop-blur-md p-8 text-center shadow-lg transition-all duration-300 ease-out hover:-translate-y-2 hover:border-emerald-600 dark:hover:border-emerald-500 hover:shadow-2xl active:scale-[0.98] cursor-pointer disabled:opacity-70 flex flex-col items-center"
            >
              <div className="absolute top-0 inset-x-0 h-1 bg-emerald-600 dark:bg-emerald-500 opacity-85 group-hover:opacity-100 transition-opacity" />
              <div className="relative mx-auto w-24 h-24 rounded-2xl bg-slate-100/90 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 ring-4 ring-slate-100/70 dark:ring-zinc-900 flex items-center justify-center mb-6 transition-all duration-300 ease-out group-hover:scale-110 group-hover:rotate-3 group-hover:bg-emerald-600 group-hover:border-emerald-600 group-hover:ring-emerald-100 dark:group-hover:bg-emerald-600 dark:group-hover:border-emerald-500 dark:group-hover:ring-emerald-950/60 shadow-xs">
                <Globe className="w-11 h-11 text-slate-800 dark:text-zinc-100 transition-colors duration-300 group-hover:text-white" />
              </div>

              <div className="flex items-center justify-center gap-2">
                <span className="text-xl font-semibold tracking-tight text-slate-900 dark:text-zinc-100">
                  Website
                </span>
                <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                  URL Clone
                </span>
              </div>
              <p className="mt-2.5 text-xs text-slate-500 dark:text-zinc-400 leading-relaxed max-w-[230px]">
                Paste any live website URL to clone or generate responsive sites
              </p>

              <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5 text-[10px] font-medium text-slate-500 dark:text-zinc-400">
                <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-zinc-950 border border-slate-200/80 dark:border-zinc-800">
                  URL Cloner
                </span>
                <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-zinc-950 border border-slate-200/80 dark:border-zinc-800">
                  Multi-Section
                </span>
                <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-zinc-950 border border-slate-200/80 dark:border-zinc-800">
                  Live Preview
                </span>
              </div>

              <div className="mt-6 w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-950 px-5 py-2.5 text-xs font-semibold transition-all duration-300 group-hover:bg-emerald-600 group-hover:text-white dark:group-hover:bg-emerald-500 dark:group-hover:text-white">
                <span>{navigatingTo === "website" ? "Opening Studio..." : "Open Website Studio"}</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform duration-300 group-hover:translate-x-1" />
              </div>
            </button>
          </div>

          {/* Compact Resume Recent Link */}
          {latestProject && (
            <div className="animate-enter-up-late pt-2">
              <Link
                href={`/studio?project=${latestProject.id}`}
                className="inline-flex items-center gap-2.5 rounded-full border border-slate-200/90 dark:border-zinc-800 bg-white/90 dark:bg-zinc-900/90 backdrop-blur-md px-4 py-2 text-xs text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-zinc-100 hover:border-slate-300 dark:hover:border-zinc-700 transition shadow-sm"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-blue-600 dark:bg-blue-400" />
                <span>Resume recent:</span>
                <span className="font-semibold text-slate-900 dark:text-zinc-100">
                  {latestProject.name}
                </span>
                <span className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 bg-slate-100 dark:bg-zinc-800 px-1.5 py-0.5 rounded">
                  v{latestProject.activeVersionNumber}
                </span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
