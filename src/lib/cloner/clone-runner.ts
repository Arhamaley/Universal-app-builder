import { cloneAppWithAi, cloneWebsiteWithAi } from "@/lib/ai/generator";
import {
  buildClonedFilesFromBlueprint,
  buildSyntheticUrlBlueprint,
  fetchPublicUrlBlueprint,
  findAppPreset,
} from "@/lib/cloner/extract";
import { validateExternalCloneUrl } from "@/lib/security/ssrf";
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
  if (options?.mode === "blueprint") {
    const blueprint = await fetchPublicUrlBlueprint(rawUrl);
    const host = new URL(blueprint.sourceUrl).hostname;
    return {
      files: buildClonedFilesFromBlueprint(blueprint),
      summary: `Cloned blueprint: ${host}`,
      sourceTitle: blueprint.title,
      sourceUrl: blueprint.sourceUrl,
      mode: "local_engine",
    };
  }

  const ssrfCheck = validateExternalCloneUrl(rawUrl);
  if (!ssrfCheck.valid || !ssrfCheck.normalizedUrl) {
    throw new Error(ssrfCheck.reason ?? "Invalid URL.");
  }

  let blueprint;
  try {
    blueprint = await fetchPublicUrlBlueprint(ssrfCheck.normalizedUrl);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (/Internal or private|private or internal|Could not resolve|Only http|embedded credentials|Unsafe redirect|Invalid/i.test(msg)) {
      throw err;
    }
    blueprint = buildSyntheticUrlBlueprint(ssrfCheck.normalizedUrl);
  }

  const host = new URL(blueprint.sourceUrl).hostname;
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
 * or a plain-text app name/specification. Never crashes on anti-bot 403/SPA shells.
 */
export async function executeAppClone(
  appTarget: string,
  options?: AppCloneOptions,
): Promise<ExecutedCloneResult> {
  const trimmed = appTarget.trim();
  const looksLikeUrl =
    /^https?:\/\//i.test(trimmed) ||
    (/^[a-z0-9-]+(\.[a-z0-9-]+)+\/?.*$/i.test(trimmed) && !trimmed.includes(" "));

  const preset = findAppPreset(options?.presetId ?? trimmed);

  if (looksLikeUrl) {
    const ssrfCheck = validateExternalCloneUrl(trimmed);
    if (!ssrfCheck.valid || !ssrfCheck.normalizedUrl) {
      throw new Error(ssrfCheck.reason ?? "Invalid app URL.");
    }

    const host = new URL(ssrfCheck.normalizedUrl).hostname;
    if (preset) {
      const generated = await cloneAppWithAi(preset.prompt, options?.customInstruction);
      return {
        files: generated.files,
        summary: `Cloned app: ${preset.name.slice(0, 80)}`,
        sourceTitle: preset.name,
        sourceUrl: ssrfCheck.normalizedUrl,
        mode: generated.mode,
      };
    }

    try {
      const blueprint = await fetchPublicUrlBlueprint(ssrfCheck.normalizedUrl);
      const hasUsefulContent =
        blueprint.headings.length > 0 || blueprint.sections.length > 0;
      if (hasUsefulContent) {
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
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      // Never swallow explicit SSRF / internal IP blocks
      if (/Internal or private|private or internal|Could not resolve|Only http|embedded credentials|Unsafe redirect|Invalid/i.test(msg)) {
        throw err;
      }
    }

    // Many web apps block scraping (403/401) or serve an empty SPA shell; synthesize directly via AI
    const fallbackPrompt = `Clone the complete user interface, navigation layout, visual styling, and working interactive client-side features of the web application "${trimmed}" (${host}).`;
    const generated = await cloneAppWithAi(fallbackPrompt, options?.customInstruction);
    return {
      files: generated.files,
      summary: `Cloned app: ${host.slice(0, 80)}`,
      sourceTitle: host,
      sourceUrl: ssrfCheck.normalizedUrl,
      mode: generated.mode,
    };
  }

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
