"use client";

import { useCallback, useEffect, useState } from "react";
import { Coins, Sparkles } from "lucide-react";
import { TopNav } from "@/components/layout/TopNav";
import { cn } from "@/lib/utils";

interface LedgerItem {
  id: string;
  delta: number;
  reason: string;
  createdAt: string;
}

interface AuditItem {
  id: string;
  action: string;
  summary: string;
  createdAt: string;
}

interface OverviewData {
  workspace: { id: string; name: string; planTier: string };
  creditBalance: number;
  creditLedger: LedgerItem[];
  auditLogs: AuditItem[];
  session: { role: string };
}

export function BillingClient() {
  const [data, setData] = useState<OverviewData | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "ok" | "error"; text: string } | null>(null);

  const refreshOverview = useCallback(async () => {
    const res = await fetch("/api/projects");
    if (res.ok) {
      setData((await res.json()) as OverviewData);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/projects")
      .then((res) => (res.ok ? (res.json() as Promise<OverviewData>) : null))
      .then((json) => {
        if (active && json) setData(json);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  async function handleAction(action: "topup_100" | "upgrade_pro") {
    setBusy(action);
    setFeedback(null);
    try {
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFeedback({ type: "error", text: json.error ?? "Action denied." });
        return;
      }
      await refreshOverview();
      setFeedback({
        type: "ok",
        text: action === "upgrade_pro" ? "Upgraded to Pro (+500 credits)." : "Added +100 credits.",
      });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-zinc-950 text-slate-900 dark:text-zinc-100">
      <TopNav activePath="/billing" creditBalance={data?.creditBalance} />

      <main className="max-w-4xl mx-auto p-6 space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-semibold text-slate-900 dark:text-zinc-100">
            Credits &amp; Plan
          </h1>
          <span className="text-xs text-slate-500 dark:text-zinc-400">
            Plan: {data?.workspace.planTier ?? "free"}
          </span>
        </div>

        <section className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
          <div>
            <div className="text-xs text-slate-500 dark:text-zinc-400">
              Available Build &amp; Clone Credits
            </div>
            <div className="text-2xl font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-2 mt-1">
              <Coins className="w-5 h-5 text-amber-600 dark:text-amber-400" />
              {data ? `${data.creditBalance} credits` : "..."}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => handleAction("topup_100")}
              className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 hover:bg-slate-50 dark:hover:bg-zinc-800 text-xs font-medium text-slate-700 dark:text-zinc-200 cursor-pointer"
            >
              +100 Credits
            </button>
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => handleAction("upgrade_pro")}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-xs font-semibold text-white cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Upgrade Pro (+500)
            </button>
          </div>
        </section>

        {feedback && (
          <p
            className={cn(
              "text-xs rounded-lg px-3 py-2 border",
              feedback.type === "ok"
                ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300"
                : "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300",
            )}
          >
            {feedback.text}
          </p>
        )}

        <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
              Credit History
            </h2>
            <div className="space-y-1.5 max-h-72 overflow-y-auto">
              {(data?.creditLedger ?? []).map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center justify-between text-xs py-2 border-b border-slate-100 dark:border-zinc-800 last:border-0"
                >
                  <span className="font-mono text-slate-700 dark:text-zinc-300">{entry.reason}</span>
                  <span
                    className={
                      entry.delta >= 0
                        ? "text-emerald-700 dark:text-emerald-400 font-medium"
                        : "text-rose-600 dark:text-rose-400 font-medium"
                    }
                  >
                    {entry.delta >= 0 ? `+${entry.delta}` : entry.delta}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-2.5">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
              Activity Log
            </h2>
            <div className="space-y-1.5 max-h-72 overflow-y-auto">
              {(data?.auditLogs ?? []).map((log) => (
                <div
                  key={log.id}
                  className="text-xs py-2 border-b border-slate-100 dark:border-zinc-800 last:border-0"
                >
                  <span className="font-mono text-blue-700 dark:text-blue-400 block">{log.action}</span>
                  <span className="text-slate-600 dark:text-zinc-400">{log.summary}</span>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
