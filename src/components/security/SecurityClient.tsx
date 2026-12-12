"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, ShieldCheck } from "lucide-react";
import { TopNav } from "@/components/layout/TopNav";
import { scanFilesForSecrets } from "@/lib/preview/bundler";

interface HealthPayload {
  storageMode: string;
  databaseConnected: boolean;
  aiMode: string;
  aiModel: string;
}

const CONTROLS = [
  "Sandboxed preview iframe (no same-origin access)",
  "Content-Security-Policy & X-Frame-Options: DENY",
  "CSRF same-origin enforcement on API mutations",
  "Scrypt password hashing & HMAC HTTP-only sessions",
  "SSRF + DNS rebinding protection on URL cloning",
  "Sliding-window rate limiting & permission controls",
];

export function SecurityClient() {
  const [health, setHealth] = useState<HealthPayload | null>(null);
  const [testUrl, setTestUrl] = useState("http://169.254.169.254/latest/meta-data");
  const [urlResult, setUrlResult] = useState<string | null>(null);
  const [sampleCode, setSampleCode] = useState('const key = "AIzaSyDemoLeakCheck1234567890123456";');

  useEffect(() => {
    fetch("/api/health")
      .then((res) => res.json())
      .then((data: HealthPayload) => setHealth(data))
      .catch(() => {});
  }, []);

  const secrets = scanFilesForSecrets([
    { path: "snippet.ts", language: "ts", content: sampleCode },
  ]);

  async function handleTestSsrf(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/projects/validate-url", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: testUrl }),
    });
    const data = (await res.json()) as { valid?: boolean; normalizedUrl?: string; error?: string };
    setUrlResult(res.ok && data.valid ? `Allowed: ${data.normalizedUrl}` : `Blocked: ${data.error}`);
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-zinc-950 text-slate-900 dark:text-zinc-100">
      <TopNav activePath="/security" />

      <main className="max-w-3xl mx-auto p-6 space-y-6">
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-semibold flex items-center gap-2 text-slate-900 dark:text-zinc-100">
            <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            Security
          </h1>
          <span className="text-xs text-slate-500 dark:text-zinc-400">
            {health ? `${health.storageMode} • ${health.aiModel}` : "Checking..."}
          </span>
        </div>

        <section className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5 shadow-xs">
          {CONTROLS.map((item) => (
            <div key={item} className="text-xs text-slate-700 dark:text-zinc-300 flex items-center gap-2">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>{item}</span>
            </div>
          ))}
        </section>

        <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <form
            onSubmit={handleTestSsrf}
            className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-2.5 shadow-xs"
          >
            <div className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
              SSRF URL Check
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
            {urlResult && <p className="text-xs text-amber-700 dark:text-amber-300">{urlResult}</p>}
          </form>

          <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 space-y-2.5 shadow-xs">
            <div className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
              Export Secret Scanner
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
      </main>
    </div>
  );
}
