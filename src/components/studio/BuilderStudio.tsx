"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Code2,
  Coins,
  Download,
  ExternalLink,
  Eye,
  Globe,
  Laptop,
  Loader2,
  Lock,
  Plus,
  RotateCcw,
  RotateCw,
  Smartphone,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { buildSandboxedPreviewHtml, scanFilesForSecrets } from "@/lib/preview/bundler";
import { STARTER_TEMPLATES } from "@/lib/templates/catalog";
import { cn } from "@/lib/utils";
import type { ProjectFile } from "@/lib/validation/project";

interface ProjectVersionRecord {
  versionNumber: number;
  summary: string;
  createdAt: string;
  files: ProjectFile[];
}

interface ProjectRecord {
  id: string;
  name: string;
  slug: string;
  visibility?: "private" | "public";
  activeVersionNumber: number;
  versions: ProjectVersionRecord[];
}

function inferLanguage(filename: string): ProjectFile["language"] {
  if (filename.endsWith(".css")) return "css";
  if (filename.endsWith(".html")) return "html";
  if (filename.endsWith(".json")) return "json";
  if (filename.endsWith(".md")) return "md";
  if (filename.endsWith(".tsx")) return "tsx";
  return "ts";
}

export function BuilderStudio() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const projectParam = searchParams.get("project");
  const templateParam = searchParams.get("template");
  const autoPromptParam = searchParams.get("autoprompt");

  const [project, setProject] = useState<ProjectRecord | null>(null);
  const [creditBalance, setCreditBalance] = useState<number>(100);
  const [draftFiles, setDraftFiles] = useState<ProjectFile[]>([]);
  const [selectedPath, setSelectedPath] = useState<string>("index.html");
  const [canvasTab, setCanvasTab] = useState<"preview" | "code">("preview");
  const [viewport, setViewport] = useState<"desktop" | "mobile">("desktop");
  const [promptInput, setPromptInput] = useState<string>("");
  const [showUrlClone, setShowUrlClone] = useState<boolean>(false);
  const [cloneUrl, setCloneUrl] = useState<string>("");
  const [newFileName, setNewFileName] = useState<string>("");
  const [showNewFileInput, setShowNewFileInput] = useState<boolean>(false);
  const [confirmDelete, setConfirmDelete] = useState<boolean>(false);
  const [previewNonce, setPreviewNonce] = useState<number>(0);
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const autoPromptRanRef = useRef<string | null>(null);

  const [notice, setNotice] = useState<{ type: "ok" | "error"; text: string } | null>(null);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isCloningUrl, setIsCloningUrl] = useState<boolean>(false);

  useEffect(() => {
    let active = true;

    async function bootstrap() {
      try {
        if (projectParam) {
          const res = await fetch(`/api/projects/${encodeURIComponent(projectParam)}`);
          const data = (await res.json()) as {
            project?: ProjectRecord;
            creditBalance?: number;
          };
          if (active && data.project) {
            setProject(data.project);
            setCreditBalance(data.creditBalance ?? 100);
            const activeVer =
              data.project.versions.find(
                (v) => v.versionNumber === data.project?.activeVersionNumber,
              ) ?? data.project.versions[data.project.versions.length - 1];
            const files = activeVer?.files ?? [];
            setDraftFiles(files.map((f) => ({ ...f })));
            setSelectedPath(files[0]?.path ?? "index.html");
            return;
          }
        }

        if (templateParam) {
          const tpl = STARTER_TEMPLATES.find((t) => t.id === templateParam);
          if (tpl) {
            const createRes = await fetch("/api/projects", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                name: `${tpl.name} Copy`,
                templateId: tpl.id,
                framework: tpl.framework,
              }),
            });
            const created = (await createRes.json()) as { project?: ProjectRecord };
            if (active && created.project) {
              router.replace(`/studio?project=${created.project.id}`);
              return;
            }
          }
        }

        const listRes = await fetch("/api/projects");
        const listData = (await listRes.json()) as {
          projects?: ProjectRecord[];
          creditBalance?: number;
        };
        const first = listData.projects?.[0];
        if (active && first) {
          setProject(first);
          setCreditBalance(listData.creditBalance ?? 100);
          const activeVer =
            first.versions.find((v) => v.versionNumber === first.activeVersionNumber) ??
            first.versions[first.versions.length - 1];
          const files = activeVer?.files ?? [];
          setDraftFiles(files.map((f) => ({ ...f })));
          setSelectedPath(files[0]?.path ?? "index.html");
        }
      } catch {
        if (active) setNotice({ type: "error", text: "Unable to load project." });
      }
    }

    bootstrap();
    return () => {
      active = false;
    };
  }, [projectParam, templateParam, router]);

  const executePrompt = useCallback(async (targetProjectId: string, rawPrompt: string) => {
    const prompt = rawPrompt.trim();
    if (prompt.length < 3) return;

    setIsGenerating(true);
    setElapsedSec(0);
    setNotice(null);
    setCanvasTab("preview");
    const interval = setInterval(() => setElapsedSec((s) => s + 1), 1000);

    try {
      const res = await fetch(`/api/projects/${targetProjectId}/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt }),
      });
      const data = (await res.json()) as {
        project?: ProjectRecord;
        creditBalance?: number;
        aiRun?: { creditsCharged: number; modelName?: string; resultingVersion: number };
        error?: string;
      };
      if (!res.ok || !data.project) {
        setNotice({ type: "error", text: data.error ?? "Generation failed." });
        return;
      }

      setProject(data.project);
      if (typeof data.creditBalance === "number") setCreditBalance(data.creditBalance);

      const nextVer = data.project.versions.find(
        (v) => v.versionNumber === data.project?.activeVersionNumber,
      );
      if (nextVer) {
        setDraftFiles(nextVer.files.map((f) => ({ ...f })));
        setSelectedPath(nextVer.files[0]?.path ?? "index.html");
      }
      setPreviewNonce((n) => n + 1);
      setPromptInput("");
      setNotice({
        type: "ok",
        text: `Built v${data.aiRun?.resultingVersion ?? data.project.activeVersionNumber} (${data.aiRun?.modelName ?? "AI"})`,
      });
    } catch {
      setNotice({ type: "error", text: "Network error during generation." });
    } finally {
      clearInterval(interval);
      setIsGenerating(false);
    }
  }, []);

  useEffect(() => {
    if (!project || !autoPromptParam) return;
    const key = `${project.id}:${autoPromptParam}`;
    if (autoPromptRanRef.current === key) return;
    autoPromptRanRef.current = key;
    router.replace(`/studio?project=${project.id}`);
    executePrompt(project.id, autoPromptParam).catch(() => {});
  }, [project, autoPromptParam, router, executePrompt]);

  const selectedFile = useMemo(
    () => draftFiles.find((file) => file.path === selectedPath) ?? draftFiles[0],
    [draftFiles, selectedPath],
  );

  const previewHtml = useMemo(() => buildSandboxedPreviewHtml(draftFiles), [draftFiles]);
  const secretFindings = useMemo(() => scanFilesForSecrets(draftFiles), [draftFiles]);

  function handleFileEdit(nextContent: string) {
    if (!selectedFile) return;
    setDraftFiles((prev) =>
      prev.map((file) =>
        file.path === selectedFile.path ? { ...file, content: nextContent } : file,
      ),
    );
  }

  function handleAddFile(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = newFileName.trim().replace(/^\/+/, "");
    if (!cleaned || cleaned.includes("..") || cleaned.startsWith("/")) {
      setNotice({ type: "error", text: "Enter a valid relative filename." });
      return;
    }
    if (draftFiles.some((f) => f.path === cleaned)) {
      setSelectedPath(cleaned);
      setShowNewFileInput(false);
      setNewFileName("");
      return;
    }
    setDraftFiles((prev) => [
      ...prev,
      { path: cleaned, language: inferLanguage(cleaned), content: "" },
    ]);
    setSelectedPath(cleaned);
    setNewFileName("");
    setShowNewFileInput(false);
  }

  function handleDeleteFile(pathToDelete: string) {
    if (draftFiles.length <= 1 || pathToDelete === "index.html") return;
    const remaining = draftFiles.filter((f) => f.path !== pathToDelete);
    setDraftFiles(remaining);
    if (selectedPath === pathToDelete) {
      setSelectedPath(remaining[0]?.path ?? "index.html");
    }
  }

  async function handleSaveSnapshot() {
    if (!project) return;
    setIsSaving(true);
    setNotice(null);
    try {
      const res = await fetch(`/api/projects/${project.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_snapshot",
          summary: "Manual code edit",
          files: draftFiles,
        }),
      });
      const data = (await res.json()) as { project?: ProjectRecord; error?: string };
      if (!res.ok || !data.project) {
        setNotice({ type: "error", text: data.error ?? "Save failed." });
        return;
      }
      setProject(data.project);
      setPreviewNonce((n) => n + 1);
      setNotice({ type: "ok", text: `Saved v${data.project.activeVersionNumber}` });
    } catch {
      setNotice({ type: "error", text: "Network error saving snapshot." });
    } finally {
      setIsSaving(false);
    }
  }

  async function handleRestoreVersion(versionNumber: number) {
    if (!project) return;
    setNotice(null);
    try {
      const res = await fetch(`/api/projects/${project.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "restore_version", versionNumber }),
      });
      const data = (await res.json()) as { project?: ProjectRecord; error?: string };
      if (!res.ok || !data.project) {
        setNotice({ type: "error", text: data.error ?? "Restore failed." });
        return;
      }
      setProject(data.project);
      const restored = data.project.versions.find((v) => v.versionNumber === versionNumber);
      if (restored) setDraftFiles(restored.files.map((f) => ({ ...f })));
      setPreviewNonce((n) => n + 1);
      setNotice({ type: "ok", text: `Restored v${versionNumber}` });
    } catch {
      setNotice({ type: "error", text: "Network error restoring version." });
    }
  }

  async function handleToggleVisibility() {
    if (!project) return;
    const nextVisibility = project.visibility === "public" ? "private" : "public";
    const res = await fetch(`/api/projects/${project.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "set_visibility", visibility: nextVisibility }),
    });
    const data = (await res.json()) as { project?: ProjectRecord; error?: string };
    if (res.ok && data.project) {
      setProject(data.project);
      setNotice({
        type: "ok",
        text: nextVisibility === "public" ? "Public link enabled" : "Set to private",
      });
    } else {
      setNotice({ type: "error", text: data.error ?? "Could not change visibility." });
    }
  }

  async function handleDeleteProject() {
    if (!project) return;
    const res = await fetch(`/api/projects/${project.id}`, { method: "DELETE" });
    if (res.ok) {
      router.push("/");
    } else {
      const data = (await res.json()) as { error?: string };
      setNotice({ type: "error", text: data.error ?? "Delete not allowed." });
      setConfirmDelete(false);
    }
  }

  async function handleCloneUrl(e: React.FormEvent) {
    e.preventDefault();
    if (!project) return;
    setIsCloningUrl(true);
    setNotice(null);
    try {
      const response = await fetch(`/api/projects/${project.id}/clone-url`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: cloneUrl }),
      });
      const data = (await response.json()) as {
        project?: ProjectRecord;
        sourceTitle?: string;
        error?: string;
      };
      if (!response.ok || !data.project) {
        setNotice({ type: "error", text: data.error ?? "URL clone failed." });
      } else {
        setProject(data.project);
        const latest = data.project.versions.find(
          (v) => v.versionNumber === data.project?.activeVersionNumber,
        );
        if (latest) {
          setDraftFiles(latest.files.map((f) => ({ ...f })));
          setSelectedPath(latest.files[0]?.path ?? "index.html");
        }
        setPreviewNonce((n) => n + 1);
        setShowUrlClone(false);
        setNotice({ type: "ok", text: `Cloned ${data.sourceTitle}` });
      }
    } catch {
      setNotice({ type: "error", text: "Unable to clone URL." });
    } finally {
      setIsCloningUrl(false);
    }
  }

  return (
    <div className="flex flex-col h-screen bg-zinc-950 text-zinc-100">
      {/* Concise Header */}
      <header className="h-13 border-b border-zinc-900 px-4 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-100"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Home
          </Link>
          <span className="text-zinc-800">/</span>
          <span className="text-sm font-medium truncate">{project?.name ?? "Loading..."}</span>
          {project && (
            <span className="text-xs font-mono text-zinc-500">v{project.activeVersionNumber}</span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/billing"
            className="hidden sm:inline-flex items-center gap-1 text-xs text-amber-300 px-2.5 py-1 rounded-full bg-zinc-900 border border-zinc-800"
          >
            <Coins className="w-3 h-3" />
            {creditBalance}
          </Link>

          {project && (
            <>
              <button
                type="button"
                onClick={handleToggleVisibility}
                className={cn(
                  "inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-md border cursor-pointer",
                  project.visibility === "public"
                    ? "border-emerald-800 bg-emerald-950/40 text-emerald-300"
                    : "border-zinc-800 bg-zinc-900 text-zinc-300",
                )}
              >
                {project.visibility === "public" ? (
                  <Globe className="w-3 h-3" />
                ) : (
                  <Lock className="w-3 h-3" />
                )}
                {project.visibility === "public" ? "Public" : "Private"}
              </button>

              {project.visibility === "public" && (
                <Link
                  href={`/p/${project.id}`}
                  target="_blank"
                  className="inline-flex items-center gap-1 text-xs text-indigo-400 hover:text-indigo-300 px-1.5"
                >
                  Open
                  <ExternalLink className="w-3 h-3" />
                </Link>
              )}

              <a
                href={`/api/projects/${project.id}/export`}
                className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-md bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200"
              >
                <Download className="w-3 h-3" />
                Export
              </a>

              {confirmDelete ? (
                <button
                  type="button"
                  onClick={handleDeleteProject}
                  className="text-xs bg-rose-600 text-white px-2.5 py-1 rounded-md cursor-pointer"
                >
                  Confirm Delete
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  title="Delete project"
                  className="p-1.5 text-zinc-500 hover:text-rose-400 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </>
          )}
        </div>
      </header>

      {secretFindings.length > 0 && (
        <div className="bg-amber-950/60 border-b border-amber-800/60 px-4 py-1.5 text-xs text-amber-200 flex items-center gap-2">
          <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span>
            Secret detected in <code className="font-mono">{secretFindings[0].path}</code> — remove
            before exporting.
          </span>
        </div>
      )}

      {/* Clean 2-Pane Workspace */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0">
        {/* Left Sidebar: Prompt + History */}
        <aside className="lg:col-span-4 xl:col-span-3 border-r border-zinc-900 flex flex-col min-h-0">
          <div className="p-4 border-b border-zinc-900 space-y-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (project) executePrompt(project.id, promptInput);
              }}
              className="space-y-2.5"
            >
              <textarea
                value={promptInput}
                onChange={(e) => setPromptInput(e.target.value)}
                rows={4}
                placeholder="Describe what to build or change..."
                className="w-full rounded-xl bg-zinc-900 border border-zinc-800 p-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-indigo-500 resize-none"
              />
              <button
                type="submit"
                disabled={!project || isGenerating}
                className="w-full py-2 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white transition disabled:opacity-50 cursor-pointer inline-flex items-center justify-center gap-1.5"
              >
                {isGenerating ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                {isGenerating ? `Building (${elapsedSec}s)...` : "Generate"}
              </button>
            </form>

            {notice && (
              <p
                className={cn(
                  "text-xs rounded-lg px-3 py-2 border",
                  notice.type === "error"
                    ? "bg-rose-950/40 border-rose-800/70 text-rose-300"
                    : "bg-emerald-950/40 border-emerald-800/70 text-emerald-300",
                )}
              >
                {notice.text}
              </p>
            )}

            <button
              type="button"
              onClick={() => setShowUrlClone((s) => !s)}
              className="text-[11px] text-zinc-500 hover:text-zinc-300 cursor-pointer"
            >
              {showUrlClone ? "Hide URL Cloner" : "+ Clone from public URL"}
            </button>

            {showUrlClone && (
              <form onSubmit={handleCloneUrl} className="flex gap-2">
                <input
                  type="text"
                  value={cloneUrl}
                  onChange={(e) => setCloneUrl(e.target.value)}
                  placeholder="https://example.com"
                  className="flex-1 min-w-0 rounded-md bg-zinc-900 border border-zinc-800 px-2.5 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  disabled={!project || isCloningUrl}
                  className="px-2.5 py-1.5 rounded-md bg-zinc-800 hover:bg-zinc-700 text-xs cursor-pointer"
                >
                  {isCloningUrl ? "..." : "Clone"}
                </button>
              </form>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Versions
            </div>
            {(project?.versions ?? [])
              .slice()
              .reverse()
              .map((snap) => {
                const isActive = snap.versionNumber === project?.activeVersionNumber;
                return (
                  <div
                    key={snap.versionNumber}
                    className={cn(
                      "rounded-lg border p-2.5 text-xs flex items-center justify-between gap-2",
                      isActive
                        ? "border-indigo-500/50 bg-indigo-950/20"
                        : "border-zinc-900 bg-zinc-900/40",
                    )}
                  >
                    <div className="min-w-0">
                      <span className="font-mono text-zinc-200 mr-1.5">
                        v{snap.versionNumber}
                      </span>
                      <span className="text-zinc-400 truncate block">{snap.summary}</span>
                    </div>
                    {!isActive && (
                      <button
                        type="button"
                        onClick={() => handleRestoreVersion(snap.versionNumber)}
                        className="shrink-0 text-[11px] text-indigo-400 hover:text-indigo-300 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        Restore
                      </button>
                    )}
                  </div>
                );
              })}
          </div>
        </aside>

        {/* Right Canvas: Preview | Code */}
        <section className="lg:col-span-8 xl:col-span-9 flex flex-col min-h-0 bg-zinc-900/20">
          <div className="h-11 border-b border-zinc-900 px-4 flex items-center justify-between bg-zinc-950">
            <div className="inline-flex p-0.5 rounded-lg bg-zinc-900 border border-zinc-800">
              <button
                type="button"
                onClick={() => setCanvasTab("preview")}
                className={cn(
                  "inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium cursor-pointer",
                  canvasTab === "preview" ? "bg-zinc-800 text-zinc-100" : "text-zinc-400",
                )}
              >
                <Eye className="w-3.5 h-3.5" />
                Preview
              </button>
              <button
                type="button"
                onClick={() => setCanvasTab("code")}
                className={cn(
                  "inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium cursor-pointer",
                  canvasTab === "code" ? "bg-zinc-800 text-zinc-100" : "text-zinc-400",
                )}
              >
                <Code2 className="w-3.5 h-3.5" />
                Code ({draftFiles.length})
              </button>
            </div>

            {canvasTab === "preview" ? (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setPreviewNonce((n) => n + 1)}
                  title="Refresh preview"
                  className="p-1.5 text-zinc-400 hover:text-zinc-100 cursor-pointer"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewport("desktop")}
                  title="Desktop"
                  className={cn(
                    "p-1.5 rounded cursor-pointer",
                    viewport === "desktop" ? "bg-zinc-800 text-zinc-100" : "text-zinc-500",
                  )}
                >
                  <Laptop className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewport("mobile")}
                  title="Mobile"
                  className={cn(
                    "p-1.5 rounded cursor-pointer",
                    viewport === "mobile" ? "bg-zinc-800 text-zinc-100" : "text-zinc-500",
                  )}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={!project || isSaving}
                onClick={handleSaveSnapshot}
                className="text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1 rounded-md cursor-pointer disabled:opacity-50"
              >
                {isSaving ? "Saving..." : "Save Code"}
              </button>
            )}
          </div>

          {canvasTab === "preview" ? (
            <div className="relative flex-1 p-4 flex items-center justify-center overflow-auto">
              {isGenerating && (
                <div className="absolute inset-4 z-10 rounded-xl bg-zinc-950/85 backdrop-blur-sm border border-indigo-500/40 flex flex-col items-center justify-center gap-2.5 text-center p-6">
                  <Loader2 className="w-7 h-7 text-indigo-400 animate-spin" />
                  <div className="text-sm font-medium text-zinc-100">
                    Generating your system... ({elapsedSec}s)
                  </div>
                </div>
              )}
              <iframe
                key={`${project?.id ?? "none"}-${project?.activeVersionNumber ?? 0}-${previewNonce}`}
                title="Sandboxed app preview"
                sandbox="allow-scripts"
                srcDoc={previewHtml}
                className={cn(
                  "bg-white rounded-xl border border-zinc-800 shadow-2xl transition-all h-full",
                  viewport === "desktop" ? "w-full" : "w-[390px] max-w-full",
                )}
              />
            </div>
          ) : (
            <div className="flex-1 flex flex-col min-h-0">
              <div className="h-9 border-b border-zinc-900 px-3 flex items-center gap-1.5 bg-zinc-950 overflow-x-auto">
                {draftFiles.map((file) => (
                  <div
                    key={file.path}
                    className={cn(
                      "inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-mono shrink-0",
                      selectedFile?.path === file.path
                        ? "bg-zinc-800 text-zinc-100"
                        : "text-zinc-400 hover:text-zinc-200",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedPath(file.path)}
                      className="cursor-pointer"
                    >
                      {file.path}
                    </button>
                    {file.path !== "index.html" && draftFiles.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleDeleteFile(file.path)}
                        className="text-zinc-500 hover:text-rose-400 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                ))}

                {showNewFileInput ? (
                  <form onSubmit={handleAddFile} className="inline-flex items-center gap-1">
                    <input
                      type="text"
                      value={newFileName}
                      onChange={(e) => setNewFileName(e.target.value)}
                      placeholder="file.css"
                      autoFocus
                      className="w-24 rounded bg-zinc-900 border border-zinc-700 px-1.5 py-0.5 text-xs font-mono"
                    />
                    <button
                      type="submit"
                      className="text-[11px] bg-indigo-600 text-white px-1.5 py-0.5 rounded cursor-pointer"
                    >
                      Add
                    </button>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowNewFileInput(true)}
                    title="Add file"
                    className="p-1 text-zinc-400 hover:text-zinc-100 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <textarea
                aria-label="Code editor"
                value={selectedFile?.content ?? ""}
                onChange={(e) => handleFileEdit(e.target.value)}
                spellCheck={false}
                className="flex-1 w-full bg-zinc-950 p-4 font-mono text-xs leading-relaxed text-zinc-200 focus:outline-none resize-none"
              />
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
