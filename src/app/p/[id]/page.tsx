import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight, Layers, Lock, ShieldCheck } from "lucide-react";
import { RemixButton } from "@/components/preview/RemixButton";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { buildSandboxedPreviewHtml } from "@/lib/preview/bundler";
import { getPublicProjectPreview } from "@/lib/projects/service";

async function PublicPreviewLoader({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const preview = await getPublicProjectPreview(id);

  if (!preview) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-zinc-950 text-slate-900 dark:text-zinc-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 text-center space-y-4 shadow-sm">
          <Lock className="w-8 h-8 text-slate-400 mx-auto" />
          <h1 className="text-lg font-semibold">Preview Not Available</h1>
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            This project is either set to private or no longer exists.
          </p>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg"
          >
            Go to Universal App Builder
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    );
  }

  const html = buildSandboxedPreviewHtml(preview.files);

  return (
    <div className="h-screen flex flex-col bg-slate-50 dark:bg-zinc-950 text-slate-900 dark:text-zinc-100">
      <header className="h-12 border-b border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-4 flex items-center justify-between text-xs shrink-0">
        <div className="flex items-center gap-2.5">
          <Layers className="w-4 h-4 text-slate-900 dark:text-zinc-100" />
          <span className="font-semibold">{preview.name}</span>
          <span className="font-mono text-slate-500 dark:text-zinc-400">
            v{preview.versionNumber}
          </span>
          <span className="inline-flex items-center gap-1 text-[11px] text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-2 py-0.5 rounded-full">
            <ShieldCheck className="w-3 h-3" />
            Sandboxed Preview
          </span>
        </div>
        <div className="flex items-center gap-2.5">
          <ThemeToggle />
          <RemixButton projectId={preview.id} />
          <Link
            href="/"
            className="inline-flex items-center gap-1 text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-zinc-100 font-medium"
          >
            Create New
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </header>

      <iframe
        title={`Public preview: ${preview.name}`}
        sandbox="allow-scripts allow-forms allow-modals"
        srcDoc={html}
        className="flex-1 w-full bg-white border-0"
      />
    </div>
  );
}

export default function PublicPreviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 dark:bg-zinc-950 text-slate-500 dark:text-zinc-400 flex items-center justify-center text-sm">
          Loading sandboxed preview...
        </div>
      }
    >
      <PublicPreviewLoader params={params} />
    </Suspense>
  );
}
