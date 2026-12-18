"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AppWindow,
  ArrowLeft,
  Code2,
  Coins,
  Crown,
  Download,
  ExternalLink,
  Eye,
  Globe,
  History,
  Laptop,
  LayoutGrid,
  Link2,
  Loader2,
  Lock,
  Menu,
  Plus,
  RotateCcw,
  RotateCw,
  Smartphone,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { PaymentCheckoutModal } from "@/components/billing/PaymentCheckoutModal";
import { AnimatedBackdrop } from "@/components/theme/AnimatedBackdrop";
import { ThemeToggle } from "@/components/theme/ThemeToggle";
import { formatPaymentSummary } from "@/lib/billing/payment";
import { isProPlanTier } from "@/lib/billing/plans";
import { findAppPreset } from "@/lib/cloner/presets";
import { buildSandboxedPreviewHtml } from "@/lib/preview/bundler";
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

function normalizeHttpUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function deriveProjectTitle(prompt: string, kind: "app" | "website"): string {
  const words = prompt
    .replace(/[^a-zA-Z0-9\s-]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 4);
  if (words.length >= 2) {
    return words.join(" ").slice(0, 48);
  }
  return kind === "app" ? "Generated App" : "Generated Website";
}

async function safeReadJson<T>(res: Response): Promise<T & { error?: string }> {
  try {
    return (await res.json()) as T & { error?: string };
  } catch {
    return {
      error: res.ok
        ? "Invalid server response."
        : `Server returned HTTP ${res.status}. Please retry.`,
    } as T & { error?: string };
  }
}

export function BuilderStudio() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const projectParam = searchParams.get("project");
  const templateParam = searchParams.get("template");
  const autoPromptParam = searchParams.get("autoprompt");
  const typeParam = searchParams.get("type");

  const [targetKind, setTargetKind] = useState<"app" | "website">(
    typeParam === "app" ? "app" : "website",
  );
  const [projectsList, setProjectsList] = useState<ProjectRecord[]>([]);
  const [project, setProject] = useState<ProjectRecord | null>(null);
  const [creditBalance, setCreditBalance] = useState<number | null>(null);
  const [planTier, setPlanTier] = useState<string>("free");
  const [proModalFeature, setProModalFeature] = useState<string | null>(null);
  const [draftFiles, setDraftFiles] = useState<ProjectFile[]>([]);
  const [selectedPath, setSelectedPath] = useState<string>("index.html");

  const [sidebarTab, setSidebarTab] = useState<"ai" | "clone" | "versions">("ai");
  const [canvasTab, setCanvasTab] = useState<"preview" | "code">("preview");
  const [mobilePane, setMobilePane] = useState<"controls" | "preview">("controls");
  const [mobileActionsOpen, setMobileActionsOpen] = useState<boolean>(false);
  const [viewport, setViewport] = useState<"desktop" | "mobile">("desktop");

  const [promptInput, setPromptInput] = useState<string>("");
  const [cloneUrl, setCloneUrl] = useState<string>("");
  const [cloneUrlTweaks, setCloneUrlTweaks] = useState<string>("");
  const [cloneUrlMode, setCloneUrlMode] = useState<"ai" | "blueprint">("ai");

  const [cloneAppTarget, setCloneAppTarget] = useState<string>("");
  const [cloneAppTweaks, setCloneAppTweaks] = useState<string>("");
  const [cloneAppUrl, setCloneAppUrl] = useState<string>("");
  const [cloneAppUrlTweaks, setCloneAppUrlTweaks] = useState<string>("");

  const [newFileName, setNewFileName] = useState<string>("");
  const [showNewFileInput, setShowNewFileNameInput] = useState<boolean>(false);
  const [confirmDelete, setConfirmDelete] = useState<boolean>(false);
  const [previewNonce, setPreviewNonce] = useState<number>(0);
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const autoPromptRanRef = useRef<string | null>(null);
  const loadedProjectIdRef = useRef<string | null>(null);

  const [notice, setNotice] = useState<{ type: "ok" | "error"; text: string } | null>(null);
  const [busyMode, setBusyMode] = useState<"ai" | "clone_url" | "clone_app" | "clone_app_url" | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);

  useEffect(() => {
    if (projectParam && loadedProjectIdRef.current === projectParam) {
      return;
    }

    let active = true;

    async function bootstrap() {
      try {
        const listRes = await fetch("/api/projects");
        if (listRes.status === 401) {
          router.replace("/login");
          return;
        }
        const listData = (await listRes.json()) as {
          workspace?: { id: string; name: string; planTier: string };
          projects?: ProjectRecord[];
          creditBalance?: number;
        };
        if (active && listData.projects) {
          setProjectsList(listData.projects);
        }
        if (active && listData.workspace?.planTier) {
          setPlanTier(listData.workspace.planTier);
        }
        if (active && typeof listData.creditBalance === "number") {
          setCreditBalance(listData.creditBalance);
        }

        if (projectParam) {
          const res = await fetch(`/api/projects/${encodeURIComponent(projectParam)}`);
          const data = (await res.json()) as {
            project?: ProjectRecord;
            creditBalance?: number;
          };
          if (active && data.project) {
            loadedProjectIdRef.current = data.project.id;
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

        if (typeParam === "app" || typeParam === "website") {
          if (active) {
            loadedProjectIdRef.current = null;
            setTargetKind(typeParam);
            setProject(null);
            setDraftFiles([]);
          }
          return;
        }

        const first = listData.projects?.[0];
        if (active && first) {
          loadedProjectIdRef.current = first.id;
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
  }, [projectParam, templateParam, typeParam, router]);

  useEffect(() => {
    if (!busyMode) return;
    const interval = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(interval);
  }, [busyMode]);

  const applyUpdatedProject = useCallback((updated: ProjectRecord, okMessage: string) => {
    loadedProjectIdRef.current = updated.id;
    setProject(updated);
    setProjectsList((prev) =>
      prev.some((p) => p.id === updated.id)
        ? prev.map((p) => (p.id === updated.id ? updated : p))
        : [updated, ...prev],
    );
    const activeVer =
      updated.versions.find((v) => v.versionNumber === updated.activeVersionNumber) ??
      updated.versions[updated.versions.length - 1];
    if (activeVer) {
      setDraftFiles(activeVer.files.map((f) => ({ ...f })));
      setSelectedPath(activeVer.files[0]?.path ?? "index.html");
    }
    setPreviewNonce((n) => n + 1);
    setCanvasTab("preview");
    setNotice({ type: "ok", text: okMessage });
  }, []);

  const executePrompt = useCallback(
    async (targetProjectId: string | null, rawPrompt: string) => {
      const prompt = rawPrompt.trim();
      if (prompt.length < 3) {
        setNotice({ type: "error", text: "Enter a prompt with at least 3 characters." });
        return;
      }

      setBusyMode("ai");
      setElapsedSec(0);
      setNotice(null);
      setCanvasTab("preview");
      setMobilePane("preview");

      try {
        let activeProjectId = targetProjectId;
        if (!activeProjectId) {
          const createRes = await fetch("/api/projects", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: AbortSignal.timeout(15_000),
            body: JSON.stringify({
              name: deriveProjectTitle(prompt, targetKind),
              framework: "static_html",
            }),
          });
          const created = await safeReadJson<{
            project?: ProjectRecord;
            creditBalance?: number;
          }>(createRes);
          if (!createRes.ok || !created.project) {
            setNotice({ type: "error", text: created.error ?? "Could not create project." });
            return;
          }
          activeProjectId = created.project.id;
        }

        const res = await fetch(`/api/projects/${activeProjectId}/generate`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: AbortSignal.timeout(45_000),
          body: JSON.stringify({ prompt }),
        });
        const data = await safeReadJson<{
          project?: ProjectRecord;
          creditBalance?: number;
          aiRun?: { creditsCharged: number; modelName?: string; resultingVersion: number };
        }>(res);
        if (!res.ok || !data.project) {
          setNotice({ type: "error", text: data.error ?? "Generation failed." });
          return;
        }
        if (typeof data.creditBalance === "number") setCreditBalance(data.creditBalance);
        setPromptInput("");
        applyUpdatedProject(
          data.project,
          `Built v${data.aiRun?.resultingVersion ?? data.project.activeVersionNumber}`,
        );
        if (!targetProjectId) {
          router.replace(`/studio?project=${data.project.id}`);
        }
      } catch {
        setNotice({ type: "error", text: "Network error during generation." });
      } finally {
        setBusyMode(null);
      }
    },
    [applyUpdatedProject, router, targetKind],
  );

  useEffect(() => {
    if (!project || !autoPromptParam) return;
    const key = `${project.id}:${autoPromptParam}`;
    if (autoPromptRanRef.current === key) return;
    autoPromptRanRef.current = key;
    router.replace(`/studio?project=${project.id}`);
    executePrompt(project.id, autoPromptParam).catch(() => {});
  }, [project, autoPromptParam, router, executePrompt]);

  useEffect(() => {
    if (!project) return;
    window.dispatchEvent(
      new CustomEvent("uab:project-context", {
        detail: {
          projectName: project.name,
          activeVersionNumber: project.activeVersionNumber,
          filePaths: draftFiles.map((f) => f.path),
        },
      }),
    );
  }, [project, draftFiles]);

  useEffect(() => {
    if (!project) return;
    function onApplyPrompt(e: Event) {
      const prompt = (e as CustomEvent<{ prompt?: string }>).detail?.prompt;
      if (prompt && project) {
        setSidebarTab("ai");
        executePrompt(project.id, prompt).catch(() => {});
      }
    }
    window.addEventListener("uab:apply-prompt", onApplyPrompt);
    return () => window.removeEventListener("uab:apply-prompt", onApplyPrompt);
  }, [project, executePrompt]);

  const selectedFile = useMemo(
    () => draftFiles.find((file) => file.path === selectedPath) ?? draftFiles[0],
    [draftFiles, selectedPath],
  );

  const previewHtml = useMemo(
    () => buildSandboxedPreviewHtml(draftFiles),
    [draftFiles],
  );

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
      setShowNewFileNameInput(false);
      setNewFileName("");
      return;
    }
    setDraftFiles((prev) => [
      ...prev,
      { path: cleaned, language: inferLanguage(cleaned), content: "" },
    ]);
    setSelectedPath(cleaned);
    setNewFileName("");
    setShowNewFileNameInput(false);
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
      applyUpdatedProject(data.project, `Restored v${versionNumber}`);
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

  async function handleCloneWebsite(e: React.FormEvent) {
    e.preventDefault();
    if (!isPro && cloneUrlMode !== "blueprint") {
      setProModalFeature("AI Full Replica Website Cloning");
      return;
    }
    const normalized = normalizeHttpUrl(cloneUrl);
    if (!normalized) {
      setNotice({ type: "error", text: "Paste a website URL first." });
      return;
    }

    setBusyMode("clone_url");
    setElapsedSec(0);
    setNotice(null);
    setCanvasTab("preview");
    setMobilePane("preview");

    try {
      const response = project
        ? await fetch(`/api/projects/${project.id}/clone-url`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: AbortSignal.timeout(45_000),
            body: JSON.stringify({
              url: normalized,
              mode: cloneUrlMode,
              customInstruction: cloneUrlTweaks.trim() || undefined,
            }),
          })
        : await fetch("/api/projects/quick-clone", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: AbortSignal.timeout(45_000),
            body: JSON.stringify({
              kind: "website",
              url: normalized,
              mode: cloneUrlMode,
              customInstruction: cloneUrlTweaks.trim() || undefined,
            }),
          });
      const data = await safeReadJson<{
        project?: ProjectRecord;
        creditBalance?: number;
        sourceTitle?: string;
        code?: string;
      }>(response);
      if (response.status === 403 && data.code === "PRO_REQUIRED") {
        setProModalFeature("AI Full Replica Website Cloning");
        return;
      }
      if (!response.ok || !data.project) {
        setNotice({ type: "error", text: data.error ?? "Website clone failed." });
      } else {
        if (typeof data.creditBalance === "number") setCreditBalance(data.creditBalance);
        applyUpdatedProject(
          data.project,
          `Cloned website: ${data.sourceTitle ?? normalized}`,
        );
        if (!project) {
          router.replace(`/studio?project=${data.project.id}`);
        }
      }
    } catch {
      setNotice({ type: "error", text: "Unable to clone website URL." });
    } finally {
      setBusyMode(null);
    }
  }

  async function runAppCloneRequest(
    rawTarget: string,
    rawTweaks: string,
    mode: "clone_app" | "clone_app_url",
  ) {
    setBusyMode(mode);
    setElapsedSec(0);
    setNotice(null);
    setCanvasTab("preview");
    setMobilePane("preview");

    try {
      const matched = findAppPreset(rawTarget);
      const response = project
        ? await fetch(`/api/projects/${project.id}/clone-app`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: AbortSignal.timeout(45_000),
            body: JSON.stringify({
              appTarget: rawTarget,
              presetId: matched?.id,
              customInstruction: rawTweaks.trim() || undefined,
            }),
          })
        : await fetch("/api/projects/quick-clone", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            signal: AbortSignal.timeout(45_000),
            body: JSON.stringify({
              kind: "app",
              appTarget: rawTarget,
              presetId: matched?.id,
              customInstruction: rawTweaks.trim() || undefined,
            }),
          });
      const data = await safeReadJson<{
        project?: ProjectRecord;
        creditBalance?: number;
        sourceTitle?: string;
        code?: string;
      }>(response);
      if (response.status === 403 && data.code === "PRO_REQUIRED") {
        setProModalFeature("External App URL Cloning");
        return;
      }
      if (!response.ok || !data.project) {
        setNotice({ type: "error", text: data.error ?? "App clone failed." });
      } else {
        if (typeof data.creditBalance === "number") setCreditBalance(data.creditBalance);
        applyUpdatedProject(
          data.project,
          `Cloned app: ${data.sourceTitle ?? rawTarget}`,
        );
        if (!project) {
          router.replace(`/studio?project=${data.project.id}`);
        }
      }
    } catch {
      setNotice({ type: "error", text: "Unable to clone app." });
    } finally {
      setBusyMode(null);
    }
  }

  async function handleCloneApp(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = cloneAppTarget.trim();
    if (cleaned.length < 2) {
      setNotice({ type: "error", text: "Enter an app name or description." });
      return;
    }
    await runAppCloneRequest(cleaned, cloneAppTweaks, "clone_app");
  }

  async function handleCloneAppUrl(e: React.FormEvent) {
    e.preventDefault();
    if (!isPro) {
      setProModalFeature("External App URL Cloning");
      return;
    }
    const normalized = normalizeHttpUrl(cloneAppUrl);
    if (!normalized) {
      setNotice({ type: "error", text: "Paste an app URL first." });
      return;
    }
    await runAppCloneRequest(normalized, cloneAppUrlTweaks, "clone_app_url");
  }

  const isPro = isProPlanTier(planTier);

  const activeBuildStep = elapsedSec < 2 ? 0 : elapsedSec < 5 ? 1 : 2;
  const busyLabel =
    busyMode === "clone_url"
      ? `Cloning website... (${elapsedSec}s)`
      : busyMode === "clone_app" || busyMode === "clone_app_url"
        ? `Cloning app... (${elapsedSec}s)`
        : `Generating ${targetKind}... (${elapsedSec}s)`;

  return (
    <div className="flex flex-col min-h-screen lg:h-screen bg-slate-50 dark:bg-zinc-950 text-slate-900 dark:text-zinc-100">
      {/* Crisp Solid Studio Top Bar */}
      <header className="border-b border-slate-200/80 dark:border-zinc-800/80 bg-white/90 dark:bg-zinc-950/90 backdrop-blur-md shrink-0 z-20">
        <div className="h-14 px-3 sm:px-4 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 flex-1">
            <Link
              href="/"
              title="Switch Mode"
              className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 px-2 sm:px-2.5 py-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-zinc-900 transition shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Switch Mode</span>
            </Link>
            <span className="hidden sm:inline text-slate-300 dark:text-zinc-700">/</span>

            {projectsList.length > 0 && project ? (
              <select
                aria-label="Select project"
                value={project.id}
                onChange={(e) => {
                  if (e.target.value === "__new__") {
                    router.push(`/studio?type=${targetKind}`);
                  } else {
                    router.push(`/studio?project=${e.target.value}`);
                  }
                }}
                className="min-w-0 max-w-[155px] sm:max-w-[210px] rounded-lg bg-slate-50 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 px-2 sm:px-2.5 py-1 text-xs font-medium text-slate-900 dark:text-zinc-100 focus:outline-none focus:border-blue-600 truncate"
              >
                <option value="__new__">+ Start Fresh {targetKind === "app" ? "App" : "Website"}</option>
                {projectsList.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-slate-900 dark:text-zinc-100 truncate">
                {targetKind === "app" ? (
                  <Smartphone className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                ) : (
                  <Globe className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                )}
                <span className="truncate">
                  {project?.name ?? (targetKind === "app" ? "App Studio" : "Website Studio")}
                </span>
              </span>
            )}

            {project && (
              <span className="text-[10px] sm:text-[11px] font-mono text-slate-500 dark:text-zinc-400 bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 px-1.5 py-0.5 rounded shrink-0">
                v{project.activeVersionNumber}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <ThemeToggle />

            <Link
              href="/billing"
              className="inline-flex items-center gap-1 text-xs text-amber-800 dark:text-amber-300 px-2 sm:px-2.5 py-1 rounded-full bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/60 font-medium"
            >
              <Coins className="w-3 h-3 shrink-0" />
              <span>{creditBalance ?? "..."}</span>
            </Link>

            <div className="hidden md:flex items-center gap-2">
              {isPro ? (
                <Link
                  href="/billing"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300"
                >
                  <Crown className="w-3 h-3" />
                  {planTier === "pro_6m" ? "PRO 6M" : "PRO"}
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={() => setProModalFeature("Pro Version")}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-200 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 cursor-pointer transition"
                >
                  <Crown className="w-3 h-3 text-amber-500" />
                  Go Pro · $10
                </button>
              )}

              {project && (
                <>
                  <button
                    type="button"
                    onClick={handleToggleVisibility}
                    className={cn(
                      "inline-flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg border cursor-pointer transition",
                      project.visibility === "public"
                        ? "border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300"
                        : "border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800",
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
                      className="inline-flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400 hover:text-blue-700 px-1.5 font-medium"
                    >
                      Open
                      <ExternalLink className="w-3 h-3" />
                    </Link>
                  )}

                  {isPro ? (
                    <a
                      href={`/api/projects/${project.id}/export`}
                      className="inline-flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-zinc-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-zinc-950 font-medium transition"
                    >
                      <Download className="w-3 h-3" />
                      Export
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setProModalFeature("ZIP Source Code Export")}
                      className="inline-flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-100 dark:bg-zinc-900 text-slate-700 dark:text-zinc-200 hover:border-blue-500 font-medium transition cursor-pointer"
                    >
                      <Lock className="w-3 h-3 text-amber-500" />
                      Export
                      <span className="text-[9px] uppercase font-bold px-1 py-0.5 rounded bg-blue-600 text-white">
                        PRO
                      </span>
                    </button>
                  )}

                  {confirmDelete ? (
                    <button
                      type="button"
                      onClick={handleDeleteProject}
                      className="text-xs bg-rose-600 text-white px-2.5 py-1.5 rounded-lg cursor-pointer"
                    >
                      Confirm Delete
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      title="Delete project"
                      className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setMobileActionsOpen((prev) => !prev)}
              aria-label={mobileActionsOpen ? "Close studio menu" : "Open studio menu"}
              aria-expanded={mobileActionsOpen}
              className="md:hidden p-1.5 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900 text-slate-700 dark:text-zinc-200 cursor-pointer"
            >
              {mobileActionsOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Clean Collapsible Mobile Project Actions Row */}
        {mobileActionsOpen && (
          <div className="md:hidden border-t border-slate-200/80 dark:border-zinc-800/80 bg-slate-50 dark:bg-zinc-900 px-3 py-2.5 flex flex-wrap items-center gap-2 text-xs">
            {isPro ? (
              <Link
                href="/billing"
                className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300"
              >
                <Crown className="w-3 h-3" />
                {planTier === "pro_6m" ? "PRO 6M" : "PRO"}
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setMobileActionsOpen(false);
                  setProModalFeature("Pro Version");
                }}
                className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1.5 rounded-lg bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 text-slate-700 dark:text-zinc-200 cursor-pointer"
              >
                <Crown className="w-3 h-3 text-amber-500" />
                Go Pro · $10
              </button>
            )}

            {project && (
              <>
                <button
                  type="button"
                  onClick={handleToggleVisibility}
                  className={cn(
                    "inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border cursor-pointer",
                    project.visibility === "public"
                      ? "border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300"
                      : "border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-slate-700 dark:text-zinc-300",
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
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 font-medium"
                  >
                    Open
                    <ExternalLink className="w-3 h-3" />
                  </Link>
                )}

                {isPro ? (
                  <a
                    href={`/api/projects/${project.id}/export`}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-950 font-medium"
                  >
                    <Download className="w-3 h-3" />
                    Export
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setMobileActionsOpen(false);
                      setProModalFeature("ZIP Source Code Export");
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 text-slate-700 dark:text-zinc-200 font-medium cursor-pointer"
                  >
                    <Lock className="w-3 h-3 text-amber-500" />
                    Export (Pro)
                  </button>
                )}

                {confirmDelete ? (
                  <button
                    type="button"
                    onClick={handleDeleteProject}
                    className="bg-rose-600 text-white px-2.5 py-1.5 rounded-lg cursor-pointer ml-auto"
                  >
                    Confirm Delete
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 cursor-pointer ml-auto"
                  >
                    <Trash2 className="w-3 h-3" />
                    Delete
                  </button>
                )}
              </>
            )}
          </div>
        )}

        {/* Mobile / Tablet Pane Switcher */}
        <div className="lg:hidden grid grid-cols-2 border-t border-slate-200/80 dark:border-zinc-800/80 bg-slate-50 dark:bg-zinc-900 p-1 gap-1">
          <button
            type="button"
            onClick={() => setMobilePane("controls")}
            className={cn(
              "py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition",
              mobilePane === "controls"
                ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-xs"
                : "text-slate-500 dark:text-zinc-400",
            )}
          >
            Builder ({targetKind === "app" ? "App" : "Website"})
          </button>
          <button
            type="button"
            onClick={() => setMobilePane("preview")}
            className={cn(
              "py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition",
              mobilePane === "preview"
                ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-xs"
                : "text-slate-500 dark:text-zinc-400",
            )}
          >
            Preview &amp; Code
          </button>
        </div>
      </header>

      {/* Clean 2-Pane Studio */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0">
        {/* Left Control Sidebar */}
        <aside
          className={cn(
            "lg:col-span-4 xl:col-span-3 lg:border-r border-slate-200 dark:border-zinc-800 flex-col min-h-0 bg-white dark:bg-zinc-950 z-10 pb-16 lg:pb-0",
            mobilePane === "controls" ? "flex flex-1" : "hidden lg:flex",
          )}
        >
          {/* App vs Website Target Selector */}
          <div className="px-3 pt-2.5 pb-2 border-b border-slate-200 dark:border-zinc-800 flex items-center justify-between gap-2 bg-white dark:bg-zinc-950">
            <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 inline-flex items-center gap-1">
              <LayoutGrid className="w-3 h-3" />
              Target
            </span>
            <div className="grid grid-cols-2 p-0.5 rounded-lg bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => setTargetKind("app")}
                className={cn(
                  "px-2.5 py-1 rounded-md text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer transition-all duration-200",
                  targetKind === "app"
                    ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-xs"
                    : "text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100",
                )}
              >
                <Smartphone className="w-3 h-3" />
                App
              </button>
              <button
                type="button"
                onClick={() => setTargetKind("website")}
                className={cn(
                  "px-2.5 py-1 rounded-md text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer transition-all duration-200",
                  targetKind === "website"
                    ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-xs"
                    : "text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100",
                )}
              >
                <Globe className="w-3 h-3" />
                Website
              </button>
            </div>
          </div>

          <div className="p-2.5 border-b border-slate-200 dark:border-zinc-800 grid grid-cols-3 gap-1 bg-slate-50 dark:bg-zinc-900">
            <button
              type="button"
              onClick={() => setSidebarTab("ai")}
              className={cn(
                "py-1.5 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1 cursor-pointer transition",
                sidebarTab === "ai"
                  ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 border border-slate-200 dark:border-zinc-700 shadow-xs"
                  : "text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100",
              )}
            >
              <Sparkles className="w-3.5 h-3.5" />
              Prompt
            </button>
            <button
              type="button"
              onClick={() => setSidebarTab("clone")}
              className={cn(
                "py-1.5 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1 cursor-pointer transition",
                sidebarTab === "clone"
                  ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 border border-slate-200 dark:border-zinc-700 shadow-xs"
                  : "text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100",
              )}
            >
              <Globe className="w-3.5 h-3.5" />
              Clone
            </button>
            <button
              type="button"
              onClick={() => setSidebarTab("versions")}
              className={cn(
                "py-1.5 rounded-lg text-xs font-medium inline-flex items-center justify-center gap-1 cursor-pointer transition",
                sidebarTab === "versions"
                  ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 border border-slate-200 dark:border-zinc-700 shadow-xs"
                  : "text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100",
              )}
            >
              <History className="w-3.5 h-3.5" />
              History
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {notice && (
              <p
                className={cn(
                  "text-xs rounded-lg px-3 py-2 border",
                  notice.type === "error"
                    ? "bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300"
                    : "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300",
                )}
              >
                {notice.text}
              </p>
            )}

            {sidebarTab === "ai" && (
              <div className="space-y-4 animate-enter-up">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    executePrompt(project?.id ?? null, promptInput);
                  }}
                  className="space-y-2.5"
                >
                  <label className="text-xs font-semibold text-slate-800 dark:text-zinc-200 block">
                    {project
                      ? "Describe what to change or add"
                      : targetKind === "app"
                        ? "Describe the app you want to build"
                        : "Describe the website you want to build"}
                  </label>
                  <div className="rounded-2xl border border-slate-200 dark:border-zinc-800 bg-slate-50/80 dark:bg-zinc-900/80 p-2.5 space-y-2 transition-all duration-200 focus-within:border-blue-600 focus-within:bg-white dark:focus-within:bg-zinc-950 focus-within:ring-4 focus-within:ring-blue-600/10">
                    <textarea
                      value={promptInput}
                      onChange={(e) => setPromptInput(e.target.value)}
                      onKeyDown={(e) => {
                        if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && busyMode === null) {
                          e.preventDefault();
                          executePrompt(project?.id ?? null, promptInput);
                        }
                      }}
                      rows={5}
                      placeholder={
                        project
                          ? "e.g. Change hero title, add interactive FAQ and working pricing switch..."
                          : targetKind === "app"
                            ? "e.g. Build an interactive finance dashboard with budget categories, filters, and dark mode..."
                            : "e.g. Build a modern portfolio website with gallery, pricing plans, and contact booking..."
                      }
                      className="w-full bg-transparent px-1 py-0.5 text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none resize-none"
                    />
                    <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200/70 dark:border-zinc-800/80">
                      <span className="text-[10px] font-mono text-slate-400 dark:text-zinc-500">
                        Ctrl+Enter
                      </span>
                      <button
                        type="submit"
                        disabled={busyMode !== null}
                        className="py-1.5 px-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-xs font-semibold text-white shadow-xs transition active:scale-[0.98] disabled:opacity-50 cursor-pointer inline-flex items-center justify-center gap-1.5"
                      >
                        {busyMode === "ai" ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="w-3.5 h-3.5" />
                        )}
                        {busyMode === "ai"
                          ? `Generating (${elapsedSec}s)...`
                          : project
                            ? "Apply Changes"
                            : targetKind === "app"
                              ? "Generate App"
                              : "Generate Website"}
                      </button>
                    </div>
                  </div>
                </form>
              </div>
            )}

            {sidebarTab === "clone" && (
              <div className="animate-enter-up">
                {targetKind === "website" ? (
                  <form
                    onSubmit={handleCloneWebsite}
                    className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900 p-3.5 space-y-3"
                  >
                    <div className="text-xs font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-1.5">
                      <Globe className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      Clone Website URL
                    </div>
                    <input
                      type="text"
                      value={cloneUrl}
                      onChange={(e) => setCloneUrl(e.target.value)}
                      placeholder="https://example.com"
                      className="w-full rounded-lg bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 px-2.5 py-2 text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-blue-600"
                    />
                    <input
                      type="text"
                      value={cloneUrlTweaks}
                      onChange={(e) => setCloneUrlTweaks(e.target.value)}
                      placeholder="Optional edits..."
                      className="w-full rounded-lg bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 px-2.5 py-1.5 text-xs text-slate-800 dark:text-zinc-200 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-blue-600"
                    />
                    <div className="flex items-center justify-between gap-2">
                      <select
                        aria-label="Clone mode"
                        value={cloneUrlMode}
                        onChange={(e) => setCloneUrlMode(e.target.value as "ai" | "blueprint")}
                        className="rounded-md bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 px-2 py-1 text-[11px] text-slate-700 dark:text-zinc-300"
                      >
                        <option value="ai">{isPro ? "AI Full Replica (Motion, Graphics & Logic)" : "AI Full Replica (Pro)"}</option>
                        <option value="blueprint">Fast Structure (Free)</option>
                      </select>
                      <button
                        type="submit"
                        disabled={busyMode !== null}
                        className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-xs font-semibold text-white cursor-pointer disabled:opacity-50 transition inline-flex items-center gap-1"
                      >
                        {!isPro && cloneUrlMode === "ai" && <Lock className="w-3 h-3" />}
                        {busyMode === "clone_url" ? `Cloning (${elapsedSec}s)` : "Clone Site"}
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="space-y-4">
                    <form
                      onSubmit={handleCloneApp}
                      className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900 p-3.5 space-y-3"
                    >
                      <div className="text-xs font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-1.5">
                        <AppWindow className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                        Clone App by Name
                      </div>
                      <input
                        type="text"
                        value={cloneAppTarget}
                        onChange={(e) => setCloneAppTarget(e.target.value)}
                        placeholder="Enter app name or prompt..."
                        className="w-full rounded-lg bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 px-2.5 py-2 text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-blue-600"
                      />
                      <input
                        type="text"
                        value={cloneAppTweaks}
                        onChange={(e) => setCloneAppTweaks(e.target.value)}
                        placeholder="Optional instructions..."
                        className="w-full rounded-lg bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 px-2.5 py-1.5 text-xs text-slate-800 dark:text-zinc-200 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-blue-600"
                      />
                      <button
                        type="submit"
                        disabled={busyMode !== null}
                        className="w-full py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-xs font-semibold text-white cursor-pointer disabled:opacity-50 transition"
                      >
                        {busyMode === "clone_app" ? `Cloning App (${elapsedSec}s)...` : "Clone App"}
                      </button>
                    </form>

                    <form
                      onSubmit={handleCloneAppUrl}
                      className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900 p-3.5 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-xs font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-1.5">
                          <Link2 className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                          Clone App from URL
                        </div>
                        <span className="inline-flex items-center gap-1 text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-blue-600 text-white">
                          <Crown className="w-2.5 h-2.5" />
                          PRO
                        </span>
                      </div>
                      <input
                        type="text"
                        value={cloneAppUrl}
                        onChange={(e) => setCloneAppUrl(e.target.value)}
                        placeholder="https://trello.com or https://app.example.com"
                        className="w-full rounded-lg bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 px-2.5 py-2 text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-blue-600"
                      />
                      <input
                        type="text"
                        value={cloneAppUrlTweaks}
                        onChange={(e) => setCloneAppUrlTweaks(e.target.value)}
                        placeholder="Optional edits (e.g. compact sidebar)..."
                        className="w-full rounded-lg bg-white dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 px-2.5 py-1.5 text-xs text-slate-800 dark:text-zinc-200 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-blue-600"
                      />
                      <button
                        type="submit"
                        disabled={busyMode !== null}
                        className="w-full py-2 rounded-lg bg-slate-900 dark:bg-zinc-100 hover:bg-slate-800 dark:hover:bg-white text-xs font-semibold text-white dark:text-zinc-950 cursor-pointer disabled:opacity-50 transition inline-flex items-center justify-center gap-1.5"
                      >
                        {!isPro && <Lock className="w-3 h-3" />}
                        {busyMode === "clone_app_url"
                          ? `Cloning App URL (${elapsedSec}s)...`
                          : isPro
                            ? "Clone App URL"
                            : "Unlock App URL Clone (Pro)"}
                      </button>
                    </form>
                  </div>
                )}
              </div>
            )}

            {sidebarTab === "versions" && (
              <div className="space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                  Saved Versions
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
                            ? "border-blue-300 dark:border-blue-800 bg-blue-50 dark:bg-blue-950/30"
                            : "border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-900",
                        )}
                      >
                        <div className="min-w-0">
                          <span className="font-mono text-slate-900 dark:text-zinc-100 font-semibold mr-1.5">
                            v{snap.versionNumber}
                          </span>
                          <span className="text-slate-600 dark:text-zinc-400 truncate block">
                            {snap.summary}
                          </span>
                        </div>
                        {!isActive && (
                          <button
                            type="button"
                            onClick={() => handleRestoreVersion(snap.versionNumber)}
                            className="shrink-0 text-[11px] text-blue-600 dark:text-blue-400 hover:text-blue-700 inline-flex items-center gap-1 cursor-pointer font-medium"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Restore
                          </button>
                        )}
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        </aside>

        {/* Right Canvas: Preview | Code */}
        <section
          className={cn(
            "lg:col-span-8 xl:col-span-9 flex-col min-h-[calc(100vh-8.5rem)] lg:min-h-0 bg-slate-100 dark:bg-zinc-900",
            mobilePane === "preview" ? "flex flex-1" : "hidden lg:flex",
          )}
        >
          <div className="min-h-11 py-1.5 lg:py-0 border-b border-slate-200 dark:border-zinc-800 px-3 sm:px-4 flex items-center justify-between gap-2 bg-white dark:bg-zinc-950">
            <div className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => setCanvasTab("preview")}
                className={cn(
                  "inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium cursor-pointer",
                  canvasTab === "preview"
                    ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-xs"
                    : "text-slate-500 dark:text-zinc-400",
                )}
              >
                <Eye className="w-3.5 h-3.5" />
                Live Preview
              </button>
              <button
                type="button"
                onClick={() => setCanvasTab("code")}
                className={cn(
                  "inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-medium cursor-pointer",
                  canvasTab === "code"
                    ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-xs"
                    : "text-slate-500 dark:text-zinc-400",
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
                  className="p-1.5 text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 cursor-pointer"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                </button>
                <div className="hidden lg:flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setViewport("desktop")}
                    title="Desktop"
                    className={cn(
                      "p-1.5 rounded cursor-pointer",
                      viewport === "desktop"
                        ? "bg-slate-100 dark:bg-zinc-800 text-slate-900 dark:text-zinc-100"
                        : "text-slate-400 dark:text-zinc-500",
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
                      viewport === "mobile"
                        ? "bg-slate-100 dark:bg-zinc-800 text-slate-900 dark:text-zinc-100"
                        : "text-slate-400 dark:text-zinc-500",
                    )}
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={!project || isSaving}
                onClick={handleSaveSnapshot}
                className="text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white px-3 py-1 rounded-lg cursor-pointer disabled:opacity-50"
              >
                {isSaving ? "Saving..." : "Save Code"}
              </button>
            )}
          </div>

          {canvasTab === "preview" ? (
            <div className="relative flex-1 p-2.5 sm:p-4 flex items-center justify-center overflow-hidden min-h-[460px]">
              <AnimatedBackdrop contained />
              {busyMode !== null && (
                <div className="absolute inset-4 z-20 rounded-xl bg-white/95 dark:bg-zinc-950/95 border border-slate-200 dark:border-zinc-800 flex flex-col items-center justify-center gap-4 text-center p-6 animate-enter-up">
                  <div className="relative w-16 h-16 flex items-center justify-center">
                    <svg
                      viewBox="0 0 64 64"
                      className="absolute inset-0 w-full h-full animate-orbit-slow text-blue-600 dark:text-blue-400"
                    >
                      <circle
                        cx="32"
                        cy="32"
                        r="28"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeDasharray="8 6"
                      />
                    </svg>
                    <Loader2 className="w-7 h-7 text-blue-600 dark:text-blue-400 animate-spin" />
                  </div>
                  <div className="space-y-1">
                    <div className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                      {busyLabel}
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2 pt-2 text-[11px]">
                      {[
                        "Understanding prompt",
                        "Generating layout & logic",
                        "Rendering preview",
                      ].map((stepLabel, idx) => (
                        <span
                          key={stepLabel}
                          className={cn(
                            "px-2.5 py-1 rounded-full border transition-all duration-300",
                            idx <= activeBuildStep
                              ? "border-blue-600 dark:border-blue-500 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300 font-medium"
                              : "border-slate-200 dark:border-zinc-800 text-slate-400 dark:text-zinc-500",
                          )}
                        >
                          {stepLabel}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {!project && draftFiles.length === 0 ? (
                <div className="relative z-10 w-full max-w-lg rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-8 text-center shadow-sm animate-enter-up space-y-5">
                  <div className="mx-auto w-16 h-16 rounded-2xl bg-slate-100 dark:bg-zinc-950 border border-slate-200 dark:border-zinc-800 flex items-center justify-center animate-float-slow">
                    {targetKind === "app" ? (
                      <Smartphone className="w-8 h-8 text-blue-600 dark:text-blue-400" />
                    ) : (
                      <Globe className="w-8 h-8 text-blue-600 dark:text-blue-400" />
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <div className="text-base font-semibold text-slate-900 dark:text-zinc-100">
                      Live {targetKind === "app" ? "App" : "Website"} Preview Stage
                    </div>
                    <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
                      {targetKind === "app"
                        ? "Describe an app on the left or switch to Clone to replicate an existing app."
                        : "Describe a website on the left or switch to Clone to paste a live URL."}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSidebarTab("clone");
                        setMobilePane("controls");
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-zinc-950 hover:bg-slate-100 dark:hover:bg-zinc-800 text-slate-700 dark:text-zinc-200 px-3.5 py-2 text-xs font-medium cursor-pointer transition"
                    >
                      {targetKind === "app" ? (
                        <AppWindow className="w-3.5 h-3.5" />
                      ) : (
                        <Globe className="w-3.5 h-3.5" />
                      )}
                      {targetKind === "app" ? "Open App Cloner" : "Open Website Cloner"}
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  className={cn(
                    "relative z-10 animate-enter-up flex flex-col rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 shadow-xl overflow-hidden transition-all duration-300 h-full",
                    viewport === "desktop" ? "w-full" : "w-[390px] max-w-full",
                  )}
                >
                  {/* Stylish Browser Preview Chrome */}
                  <div className="h-10 shrink-0 border-b border-slate-200/80 dark:border-zinc-800/80 bg-slate-50/90 dark:bg-zinc-900/90 backdrop-blur-md px-3.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-rose-400" />
                      <span className="w-2.5 h-2.5 rounded-full bg-amber-400" />
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
                    </div>
                    <div className="flex-1 max-w-md mx-auto rounded-lg border border-slate-200/90 dark:border-zinc-800 bg-white dark:bg-zinc-950 px-3 py-1 text-[11px] font-medium text-slate-500 dark:text-zinc-400 truncate text-center">
                      {project?.name ?? (targetKind === "app" ? "App Preview" : "Website Preview")}
                    </div>
                    <div className="inline-flex items-center gap-1.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 px-2.5 py-0.5 rounded-full shrink-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                      Live
                    </div>
                  </div>
                  <iframe
                    key={`${project?.id ?? "none"}-${project?.activeVersionNumber ?? 0}-${previewNonce}-${draftFiles.length}-${previewHtml.length}`}
                    title="Sandboxed app preview"
                    sandbox="allow-scripts allow-forms allow-modals"
                    srcDoc={previewHtml}
                    className="flex-1 w-full bg-white"
                  />
                </div>
              )}
            </div>
          ) : (
            <div className="flex-1 flex flex-col min-h-0 bg-white dark:bg-zinc-950">
              <div className="h-9 border-b border-slate-200 dark:border-zinc-800 px-3 flex items-center gap-1.5 bg-slate-50 dark:bg-zinc-900 overflow-x-auto">
                {draftFiles.map((file) => (
                  <div
                    key={file.path}
                    className={cn(
                      "inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-mono shrink-0",
                      selectedFile?.path === file.path
                        ? "bg-white dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 text-slate-900 dark:text-zinc-100 font-medium"
                        : "text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100",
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
                        className="text-slate-400 hover:text-rose-600 cursor-pointer"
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
                      className="w-24 rounded bg-white dark:bg-zinc-950 border border-slate-300 dark:border-zinc-700 px-1.5 py-0.5 text-xs font-mono text-slate-900 dark:text-zinc-100"
                    />
                    <button
                      type="submit"
                      className="text-[11px] bg-blue-600 text-white px-1.5 py-0.5 rounded cursor-pointer"
                    >
                      Add
                    </button>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => setShowNewFileNameInput(true)}
                    title="Add file"
                    className="p-1 text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 cursor-pointer"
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
                className="flex-1 w-full bg-white dark:bg-zinc-950 p-4 font-mono text-xs leading-relaxed text-slate-900 dark:text-zinc-100 focus:outline-none resize-none"
              />
            </div>
          )}
        </section>
      </div>

      {/* Pro Payment Checkout Modal */}
      {proModalFeature && (
        <PaymentCheckoutModal
          key={proModalFeature}
          open
          initialAction="upgrade_pro_monthly"
          featureContext={proModalFeature}
          onClose={() => setProModalFeature(null)}
          onSuccess={({ action, planTier: nextTier, creditBalance: nextBalance, payment }) => {
            setPlanTier(nextTier);
            setCreditBalance(nextBalance);
            setProModalFeature(null);
            setNotice({
              type: "ok",
              text:
                action === "upgrade_pro_semiannual"
                  ? `Paid $50.00 via ${formatPaymentSummary(payment)} — Pro 6-Month Pass activated (+3,000 credits)!`
                  : `Paid $10.00 via ${formatPaymentSummary(payment)} — Pro Monthly activated (+500 credits)!`,
            });
          }}
        />
      )}
    </div>
  );
}
