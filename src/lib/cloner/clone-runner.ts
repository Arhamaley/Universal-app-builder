import { cloneAppWithAi, cloneWebsiteWithAi } from "@/lib/ai/generator";
import {
  buildClonedFilesFromBlueprint,
  fetchPublicUrlBlueprint,
  findAppPreset,
} from "@/lib/cloner/extract";
import type { ProjectFile } from "@/lib/validation/project";

export interface WebsiteCloneOptions {
  mode?: "ai" | "blueprint";
  customInstruction?: string;
}

export interface AppCloneOptions {
  presetId?: string;
  customInstruction?: string;
}

export interface ExecutedCloneResult {
  files: ProjectFile[];
  summary: string;
  sourceTitle: string;
  sourceUrl?: string;
  mode: "gemini" | "local_engine";
}

/**
 * Fetches a public URL safely (SSRF-guarded), builds either a full AI replica or fast structural blueprint,
 * and returns normalized version metadata and files.
 */
export async function executeWebsiteClone(
  rawUrl: string,
  options?: WebsiteCloneOptions,
): Promise<ExecutedCloneResult> {
  const blueprint = await fetchPublicUrlBlueprint(rawUrl);
  const host = new URL(blueprint.sourceUrl).hostname;

  if (options?.mode === "blueprint") {
    return {
      files: buildClonedFilesFromBlueprint(blueprint),
      summary: `Cloned blueprint: ${host}`,
      sourceTitle: blueprint.title,
      sourceUrl: blueprint.sourceUrl,
      mode: "local_engine",
    };
  }

  const generated = await cloneWebsiteWithAi(blueprint, options?.customInstruction);
  return {
    files: generated.files,
    summary: `Cloned website: ${host}`,
    sourceTitle: blueprint.title,
    sourceUrl: blueprint.sourceUrl,
    mode: generated.mode,
  };
}

/**
 * Clones an interactive web application from a curated app preset, a public web-app URL,
 * or a plain-text app name/specification.
 */
export async function executeAppClone(
  appTarget: string,
  options?: AppCloneOptions,
): Promise<ExecutedCloneResult> {
  const trimmed = appTarget.trim();
  if (/^https?:\/\//i.test(trimmed)) {
    const blueprint = await fetchPublicUrlBlueprint(trimmed);
    const host = new URL(blueprint.sourceUrl).hostname;
    const generated = await cloneWebsiteWithAi(
      blueprint,
      `Focus on recreating the interactive application UI, controls, and client-side workflows of this web app. ${options?.customInstruction ?? ""}`.trim(),
    );
    return {
      files: generated.files,
      summary: `Cloned web app: ${host}`,
      sourceTitle: blueprint.title,
      sourceUrl: blueprint.sourceUrl,
      mode: generated.mode,
    };
  }

  const preset = findAppPreset(options?.presetId ?? trimmed);
  const appName = preset?.name ?? trimmed;
  const prompt =
    preset?.prompt ??
    `Clone the complete user interface, navigation layout, visual styling, and working interactive features of the app: ${trimmed}.`;

  const generated = await cloneAppWithAi(prompt, options?.customInstruction);
  return {
    files: generated.files,
    summary: `Cloned app: ${appName.slice(0, 80)}`,
    sourceTitle: appName,
    mode: generated.mode,
  };
}
