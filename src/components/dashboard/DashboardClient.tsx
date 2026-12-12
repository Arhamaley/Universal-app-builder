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
  const [checkingAuth, setCheckingAuth] = useState<boolean>(true);
  const [navigatingTo, setNavigatingTo] = useState<"app" | "website" | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/projects")
      .then(async (res) => {
        if (!active) return;
        if (res.status === 401) {
          router.replace("/login");
          return;
        }
        const data = (await res.json()) as WorkspaceOverviewResponse;
        if (active) {
          setOverview(data);
          setCheckingAuth(false);
        }
      })
      .catch(() => {
        if (active) {
          setCheckingAuth(false);
        }
      });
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
          userName={overview?.session.name}
          signedOut={!overview}
          onSignOut={handleSignOut}
        />
      </div>

      <main className="relative z-10 flex-1 flex flex-col items-center justify-center px-6 py-12">
        <div className="w-full max-w-3xl space-y-9 text-center">
          {/* Header */}
          <div className="animate-enter-up space-y-3">
            <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-3.5 py-1.5 text-xs font-medium text-slate-600 dark:text-zinc-300 shadow-xs">
              <Sparkles className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>AI Cloning &amp; Generation Studio</span>
            </div>

            <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900 dark:text-zinc-100">
              What do you want to clone or generate?
            </h1>
            <p className="text-sm text-slate-500 dark:text-zinc-400 max-w-lg mx-auto">
              Pick App or Website to open the studio with prompt engineering, cloning, and instant live preview.
            </p>
          </div>

          {/* Two Primary Icon Cards */}
          <div className="animate-enter-up-delay grid grid-cols-1 sm:grid-cols-2 gap-6 max-w-2xl mx-auto">
            {/* App Icon Card */}
            <button
              type="button"
              onClick={() => handleSelectTarget("app")}
              disabled={checkingAuth || navigatingTo !== null}
              aria-label="App - Clone or generate an interactive app"
              className="group relative rounded-3xl border-2 border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 text-center shadow-sm transition-all duration-300 ease-out hover:-translate-y-1.5 hover:border-blue-600 dark:hover:border-blue-500 hover:shadow-xl active:scale-[0.98] cursor-pointer disabled:opacity-70"
            >
              <div className="mx-auto w-24 h-24 rounded-2xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 flex items-center justify-center mb-6 transition-all duration-300 ease-out group-hover:scale-110 group-hover:-rotate-3 group-hover:bg-blue-600 group-hover:border-blue-600 dark:group-hover:bg-blue-600 dark:group-hover:border-blue-500">
                <Smartphone className="w-11 h-11 text-slate-800 dark:text-zinc-100 transition-colors duration-300 group-hover:text-white" />
              </div>

              <div className="text-xl font-semibold tracking-tight text-slate-900 dark:text-zinc-100">
                App
              </div>
              <p className="mt-2 text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
                Interactive tools, SaaS workspaces, dashboards &amp; app clones
              </p>

              <div className="mt-6 inline-flex items-center gap-1.5 rounded-xl bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-950 px-4 py-2 text-xs font-semibold transition-all duration-300 group-hover:bg-blue-600 group-hover:text-white dark:group-hover:bg-blue-500 dark:group-hover:text-white">
                <span>{navigatingTo === "app" ? "Opening Studio..." : "Open App Studio"}</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform duration-300 group-hover:translate-x-1" />
              </div>
            </button>

            {/* Website Icon Card */}
            <button
              type="button"
              onClick={() => handleSelectTarget("website")}
              disabled={checkingAuth || navigatingTo !== null}
              aria-label="Website - Clone a live URL or generate a website"
              className="group relative rounded-3xl border-2 border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 text-center shadow-sm transition-all duration-300 ease-out hover:-translate-y-1.5 hover:border-blue-600 dark:hover:border-blue-500 hover:shadow-xl active:scale-[0.98] cursor-pointer disabled:opacity-70"
            >
              <div className="mx-auto w-24 h-24 rounded-2xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 flex items-center justify-center mb-6 transition-all duration-300 ease-out group-hover:scale-110 group-hover:rotate-3 group-hover:bg-blue-600 group-hover:border-blue-600 dark:group-hover:bg-blue-600 dark:group-hover:border-blue-500">
                <Globe className="w-11 h-11 text-slate-800 dark:text-zinc-100 transition-colors duration-300 group-hover:text-white" />
              </div>

              <div className="text-xl font-semibold tracking-tight text-slate-900 dark:text-zinc-100">
                Website
              </div>
              <p className="mt-2 text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
                Paste any live website URL to clone or generate multi-page sites
              </p>

              <div className="mt-6 inline-flex items-center gap-1.5 rounded-xl bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-950 px-4 py-2 text-xs font-semibold transition-all duration-300 group-hover:bg-blue-600 group-hover:text-white dark:group-hover:bg-blue-500 dark:group-hover:text-white">
                <span>{navigatingTo === "website" ? "Opening Studio..." : "Open Website Studio"}</span>
                <ArrowRight className="w-3.5 h-3.5 transition-transform duration-300 group-hover:translate-x-1" />
              </div>
            </button>
          </div>

          {/* Compact Resume Recent Link */}
          {latestProject && (
            <div className="animate-enter-up-delay pt-2">
              <Link
                href={`/studio?project=${latestProject.id}`}
                className="inline-flex items-center gap-2 rounded-full border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 py-2 text-xs text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-zinc-100 hover:border-slate-300 dark:hover:border-zinc-700 transition shadow-xs"
              >
                <span>Resume recent:</span>
                <span className="font-semibold text-slate-900 dark:text-zinc-100">
                  {latestProject.name}
                </span>
                <span className="text-[11px] font-mono text-slate-400 dark:text-zinc-500">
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
