import { assertSafePublicDns, validateExternalCloneUrl } from "@/lib/security/ssrf";
import type { ProjectFile } from "@/lib/validation/project";
export {
  APP_CLONE_PRESETS,
  findAppPreset,
  type AppClonePreset,
} from "./presets";

export interface ExtractedTheme {
  backgroundColor: string;
  surfaceColor: string;
  textColor: string;
  mutedColor: string;
  accentColor: string;
  isDark: boolean;
}

export interface ExtractedForm {
  inputs: string[];
  submitLabel: string;
}

export interface ExtractedSection {
  heading: string;
  paragraphs: string[];
  items: string[];
}

export interface ExtractedImage {
  url: string;
  alt: string;
  role: "hero" | "logo" | "gallery";
}

export interface ExtractedDesignTokens {
  fontFamily: string;
  borderRadius: "pill" | "rounded" | "sharp";
  hasAnimations: boolean;
  layoutArchetype: "landing" | "storefront" | "dashboard" | "media" | "social" | "docs";
  keyframesSnippet: string;
}

export interface ExtractedPageBlueprint {
  sourceUrl: string;
  title: string;
  description: string;
  headings: string[];
  links: string[];
  theme: ExtractedTheme;
  buttons: string[];
  forms: ExtractedForm[];
  sections: ExtractedSection[];
  footerText: string;
  images: ExtractedImage[];
  heroImage?: string;
  logoUrl?: string;
  faviconUrl?: string;
  inlineSvgs: string[];
  widgets: string[];
  designTokens: ExtractedDesignTokens;
  rawStructureSnippet: string;
  rawStylesSnippet: string;
}

const BLUEPRINT_CACHE = new Map<
  string,
  { expiresAt: number; blueprint: ExtractedPageBlueprint }
>();
const CACHE_TTL_MS = 120_000;
const MAX_HTML_BYTES = 262_144;
const MAX_REDIRECTS = 3;

function stripTags(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<svg[\s\S]*?<\/svg>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, " ")
    .trim();
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function isDarkHex(hex: string): boolean {
  const clean = hex.replace("#", "").trim();
  if (!/^[0-9a-f]{3}([0-9a-f]{3})?$/i.test(clean)) return false;
  const full =
    clean.length === 3
      ? clean
          .split("")
          .map((c) => c + c)
          .join("")
      : clean;
  const r = Number.parseInt(full.slice(0, 2), 16);
  const g = Number.parseInt(full.slice(2, 4), 16);
  const b = Number.parseInt(full.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.45;
}

function resolveSafeAssetUrl(raw: string | undefined, baseUrl: string): string | undefined {
  const trimmed = raw?.trim();
  if (!trimmed || trimmed.startsWith("data:") || trimmed.startsWith("javascript:")) {
    return undefined;
  }
  if (/(?:1x1|pixel|spacer|doubleclick|facebook\.com\/tr|analytics|bat\.bing)/i.test(trimmed)) {
    return undefined;
  }
  try {
    const resolved = new URL(trimmed, baseUrl);
    if (resolved.protocol !== "http:" && resolved.protocol !== "https:") {
      return undefined;
    }
    return resolved.toString();
  } catch {
    return undefined;
  }
}

function sanitizeInlineSvg(rawSvg: string): string | null {
  const cleaned = rawSvg
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "")
    .replace(/\son[a-z]+\s*=\s*["'][^"']*["']/gi, "")
    .replace(/\son[a-z]+\s*=\s*[^\s>]+/gi, "")
    .replace(/href\s*=\s*["']\s*javascript:[^"']*["']/gi, "")
    .trim();

  if (
    cleaned.length < 36 ||
    cleaned.length > 2600 ||
    !/<(?:path|circle|rect|polygon|line|polyline|ellipse)\b/i.test(cleaned)
  ) {
    return null;
  }
  return cleaned;
}

function extractInlineSvgs(html: string): string[] {
  const svgs: string[] = [];
  const svgRegex = /<svg\b[^>]*>[\s\S]*?<\/svg>/gi;
  let match: RegExpExecArray | null;
  while ((match = svgRegex.exec(html)) !== null && svgs.length < 6) {
    const safe = sanitizeInlineSvg(match[0]);
    if (safe && !svgs.includes(safe)) {
      svgs.push(safe);
    }
  }
  return svgs;
}

function extractImagesFromHtml(
  sourceUrl: string,
  html: string,
  title: string,
): {
  images: ExtractedImage[];
  heroImage?: string;
  logoUrl?: string;
  faviconUrl?: string;
} {
  const seen = new Set<string>();
  const images: ExtractedImage[] = [];

  const ogImage = resolveSafeAssetUrl(
    html.match(/<meta[^>]+(?:property|name)=["'](?:og:image|twitter:image)["'][^>]+content=["']([^"']+)["']/i)?.[1] ??
      html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["'](?:og:image|twitter:image)["']/i)?.[1],
    sourceUrl,
  );
  const faviconUrl = resolveSafeAssetUrl(
    html.match(/<link[^>]+rel=["'][^"']*icon[^"']*["'][^>]+href=["']([^"']+)["']/i)?.[1] ??
      html.match(/<link[^>]+href=["']([^"']+)["'][^>]+rel=["'][^"']*icon[^"']*["']/i)?.[1],
    sourceUrl,
  );

  let logoUrl: string | undefined;
  let heroImage = ogImage;

  if (ogImage) {
    seen.add(ogImage);
    images.push({ url: ogImage, alt: `${title} feature preview`, role: "hero" });
  }

  const imgRegex = /<img\b([^>]+)>/gi;
  let match: RegExpExecArray | null;
  while ((match = imgRegex.exec(html)) !== null && images.length < 10) {
    const attrs = match[1] ?? "";
    const src =
      attrs.match(/\b(?:src|data-src|data-lazy-src)=["']([^"']+)["']/i)?.[1] ??
      attrs.match(/\bsrcset=["']([^"',\s]+)/i)?.[1];
    const resolved = resolveSafeAssetUrl(src, sourceUrl);
    if (!resolved || seen.has(resolved)) continue;

    const width = Number.parseInt(attrs.match(/\bwidth=["']?(\d+)/i)?.[1] ?? "0", 10);
    const height = Number.parseInt(attrs.match(/\bheight=["']?(\d+)/i)?.[1] ?? "0", 10);
    if ((width > 0 && width <= 2) || (height > 0 && height <= 2)) continue;

    const alt = stripTags(attrs.match(/\balt=["']([^"']*)["']/i)?.[1] ?? "") || title;
    const isLikelyLogo = /\b(logo|brand|wordmark|navbar-brand)\b/i.test(attrs + resolved);
    seen.add(resolved);

    if (isLikelyLogo && !logoUrl) {
      logoUrl = resolved;
      images.push({ url: resolved, alt: alt.slice(0, 80), role: "logo" });
      continue;
    }

    if (!heroImage) {
      heroImage = resolved;
      images.push({ url: resolved, alt: alt.slice(0, 80), role: "hero" });
    } else {
      images.push({ url: resolved, alt: alt.slice(0, 80), role: "gallery" });
    }
  }

  return { images, heroImage, logoUrl: logoUrl ?? faviconUrl, faviconUrl };
}

function extractThemeFromHtml(html: string): {
  theme: ExtractedTheme;
  designTokens: ExtractedDesignTokens;
  rawStylesSnippet: string;
} {
  const styleBlocks: string[] = [];
  const styleRegex = /<style[^>]*>([\s\S]*?)<\/style>/gi;
  let styleMatch: RegExpExecArray | null;
  while ((styleMatch = styleRegex.exec(html)) !== null && styleBlocks.length < 6) {
    styleBlocks.push(styleMatch[1] ?? "");
  }
  const combinedStyles = styleBlocks.join("\n");

  const themeColorMeta =
    html.match(/<meta[^>]+name=["']theme-color["'][^>]+content=["']([^"']+)["']/i)?.[1] ??
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']theme-color["']/i)?.[1];

  const bgMatch = combinedStyles.match(
    /(?:body|:root|html)[^{]*\{[^}]*background(?:-color)?\s*:\s*(#[0-9a-f]{3,6}|rgb\([^)]+\))/i,
  );
  const colorMatches = [
    ...(combinedStyles.match(/#[0-9a-f]{6}\b/gi) ?? []),
    ...(html.slice(0, 30_000).match(/#[0-9a-f]{6}\b/gi) ?? []),
  ];

  const accentCandidate =
    themeColorMeta?.trim() ||
    colorMatches.find((hex) => {
      const lower = hex.toLowerCase();
      return (
        lower !== "#ffffff" &&
        lower !== "#000000" &&
        lower !== "#f8fafc" &&
        lower !== "#09090b" &&
        lower !== "#111827"
      );
    }) ||
    "#6366f1";

  const bodyBg = bgMatch?.[1]?.trim();
  const darkHint =
    (bodyBg?.startsWith("#") && isDarkHex(bodyBg)) ||
    /<(?:html|body)[^>]+class=["'][^"']*\bdark\b/i.test(html) ||
    (themeColorMeta?.startsWith("#") && isDarkHex(themeColorMeta));

  const fontMatch = combinedStyles.match(/font-family\s*:\s*([^;}\n]+)/i);
  const radiusMatch = combinedStyles.match(/border-radius\s*:\s*(\d+)/i);
  const radiusPx = radiusMatch ? Number.parseInt(radiusMatch[1], 10) : 12;
  const keyframesMatches = combinedStyles.match(/@keyframes\s+[^{]+\{[\s\S]*?\}\s*\}/gi) ?? [];
  const hasAnimations =
    keyframesMatches.length > 0 || /transition\s*:|animation\s*:/i.test(combinedStyles);

  const lowerHtml = html.toLowerCase();
  const layoutArchetype: ExtractedDesignTokens["layoutArchetype"] =
    /\b(add to cart|checkout|price|delivery|menu|order now|bag)\b/.test(lowerHtml)
      ? "storefront"
      : /\b(playlist|audio|video|track|stream|watch|listen)\b/.test(lowerHtml)
        ? "media"
        : /\b(dashboard|analytics|revenue|metrics|chart|kpi|workspace)\b/.test(lowerHtml)
          ? "dashboard"
          : /\b(feed|followers|like|comment|post|stories)\b/.test(lowerHtml)
            ? "social"
            : /\b(docs|documentation|sidebar|markdown|wiki)\b/.test(lowerHtml)
              ? "docs"
              : "landing";

  const theme: ExtractedTheme = darkHint
    ? {
        backgroundColor: bodyBg?.startsWith("#") ? bodyBg : "#09090b",
        surfaceColor: "#18181b",
        textColor: "#f4f4f5",
        mutedColor: "#a1a1aa",
        accentColor: accentCandidate.startsWith("#") ? accentCandidate : "#6366f1",
        isDark: true,
      }
    : {
        backgroundColor: bodyBg?.startsWith("#") ? bodyBg : "#f8fafc",
        surfaceColor: "#ffffff",
        textColor: "#0f172a",
        mutedColor: "#475569",
        accentColor: accentCandidate.startsWith("#") ? accentCandidate : "#4f46e5",
        isDark: false,
      };

  return {
    theme,
    designTokens: {
      fontFamily: fontMatch?.[1]?.trim().slice(0, 80) || "system-ui, -apple-system, sans-serif",
      borderRadius: radiusPx >= 24 ? "pill" : radiusPx <= 4 ? "sharp" : "rounded",
      hasAnimations,
      layoutArchetype,
      keyframesSnippet: keyframesMatches.slice(0, 3).join("\n").slice(0, 1400),
    },
    rawStylesSnippet: combinedStyles.trim().slice(0, 3200),
  };
}

function detectInteractiveWidgets(html: string): string[] {
  const lower = html.toLowerCase();
  const widgets: string[] = [];
  if (/<input[^>]+type=["']search["']|placeholder=["'][^"']*search/i.test(lower)) widgets.push("search");
  if (/role=["']tablist["']|role=["']tab["']|data-tab/i.test(lower)) widgets.push("tabs");
  if (/<form\b/i.test(lower)) widgets.push("forms");
  if (/<(?:video|audio|canvas)\b/i.test(lower)) widgets.push("media");
  if (/\b(cart|basket|checkout|order)\b/i.test(lower)) widgets.push("cart");
  if (/<dialog\b|aria-modal|drawer/i.test(lower)) widgets.push("modals");
  if (/<svg\b/i.test(lower)) widgets.push("vector_graphics");
  if (/<img\b/i.test(lower)) widgets.push("images");
  return widgets;
}

/**
 * Extracts a comprehensive visual, structural, media, graphics, motion, and widget
 * blueprint from HTML for high-fidelity cloning.
 */
export function extractBlueprintFromHtml(
  sourceUrl: string,
  html: string,
): ExtractedPageBlueprint {
  const host = new URL(sourceUrl).hostname;
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = stripTags(titleMatch?.[1] ?? "") || host;

  const descMatch =
    html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i) ??
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i);
  const description =
    stripTags(descMatch?.[1] ?? "") || `Cloned website inspired by ${host}.`;

  const headings: string[] = [];
  const headingRegex = /<h[123][^>]*>([\s\S]*?)<\/h[123]>/gi;
  let match: RegExpExecArray | null;
  while ((match = headingRegex.exec(html)) !== null && headings.length < 8) {
    const clean = stripTags(match[1] ?? "");
    if (clean.length >= 3 && !headings.includes(clean)) {
      headings.push(clean.slice(0, 90));
    }
  }

  const links: string[] = [];
  const linkRegex = /<a[^>]*>([\s\S]*?)<\/a>/gi;
  while ((match = linkRegex.exec(html)) !== null && links.length < 6) {
    const clean = stripTags(match[1] ?? "");
    if (
      clean.length >= 2 &&
      clean.length <= 24 &&
      !/^(skip|jump)\s+to\b/i.test(clean) &&
      !links.includes(clean)
    ) {
      links.push(clean);
    }
  }

  const buttons: string[] = [];
  const buttonRegex = /<button[^>]*>([\s\S]*?)<\/button>/gi;
  while ((match = buttonRegex.exec(html)) !== null && buttons.length < 6) {
    const clean = stripTags(match[1] ?? "");
    if (clean.length >= 2 && clean.length <= 32 && !buttons.includes(clean)) {
      buttons.push(clean);
    }
  }

  const forms: ExtractedForm[] = [];
  const formRegex = /<form[^>]*>([\s\S]*?)<\/form>/gi;
  while ((match = formRegex.exec(html)) !== null && forms.length < 3) {
    const formHtml = match[1] ?? "";
    const inputs: string[] = [];
    const inputRegex =
      /<(?:input|textarea|select)[^>]*(?:placeholder|aria-label|name)=["']([^"']+)["'][^>]*>/gi;
    let inMatch: RegExpExecArray | null;
    while ((inMatch = inputRegex.exec(formHtml)) !== null && inputs.length < 5) {
      const label = inMatch[1]?.trim();
      if (label && !inputs.includes(label)) inputs.push(label.slice(0, 40));
    }
    const submitMatch = formHtml.match(/<button[^>]*>([\s\S]*?)<\/button>/i);
    const submitLabel = stripTags(submitMatch?.[1] ?? "") || "Submit";
    if (inputs.length > 0 || submitLabel) {
      forms.push({
        inputs: inputs.length > 0 ? inputs : ["Email or Query"],
        submitLabel: submitLabel.slice(0, 28),
      });
    }
  }

  const sections: ExtractedSection[] = [];
  const blockRegex = /<(?:section|article|main)[^>]*>([\s\S]*?)<\/(?:section|article|main)>/gi;
  while ((match = blockRegex.exec(html)) !== null && sections.length < 6) {
    const blockHtml = match[1] ?? "";
    const secHead = stripTags(blockHtml.match(/<h[1-4][^>]*>([\s\S]*?)<\/h[1-4]>/i)?.[1] ?? "");
    const paragraphs: string[] = [];
    const pRegex = /<p[^>]*>([\s\S]*?)<\/p>/gi;
    let pMatch: RegExpExecArray | null;
    while ((pMatch = pRegex.exec(blockHtml)) !== null && paragraphs.length < 3) {
      const pClean = stripTags(pMatch[1] ?? "");
      if (pClean.length >= 16) paragraphs.push(pClean.slice(0, 220));
    }
    const items: string[] = [];
    const liRegex = /<li[^>]*>([\s\S]*?)<\/li>/gi;
    let liMatch: RegExpExecArray | null;
    while ((liMatch = liRegex.exec(blockHtml)) !== null && items.length < 5) {
      const liClean = stripTags(liMatch[1] ?? "");
      if (liClean.length >= 3) items.push(liClean.slice(0, 100));
    }
    if (secHead || paragraphs.length > 0 || items.length > 0) {
      sections.push({
        heading: secHead.slice(0, 90) || `Section ${sections.length + 1}`,
        paragraphs,
        items,
      });
    }
  }

  if (sections.length === 0) {
    const topParagraphs: string[] = [];
    const pRegex = /<p[^>]*>([\s\S]*?)<\/p>/gi;
    let pMatch: RegExpExecArray | null;
    while ((pMatch = pRegex.exec(html)) !== null && topParagraphs.length < 4) {
      const pClean = stripTags(pMatch[1] ?? "");
      if (pClean.length >= 20) topParagraphs.push(pClean.slice(0, 220));
    }
    for (const [idx, h] of headings.slice(1, 5).entries()) {
      sections.push({
        heading: h,
        paragraphs: topParagraphs[idx] ? [topParagraphs[idx]] : [],
        items: [],
      });
    }
  }

  const footerMatch = html.match(/<footer[^>]*>([\s\S]*?)<\/footer>/i);
  const footerText =
    stripTags(footerMatch?.[1] ?? "").slice(0, 160) || `${title} — Interactive Replica`;

  const { images, heroImage, logoUrl, faviconUrl } = extractImagesFromHtml(sourceUrl, html, title);
  const inlineSvgs = extractInlineSvgs(html);
  const { theme, designTokens, rawStylesSnippet } = extractThemeFromHtml(html);
  const widgets = detectInteractiveWidgets(html);

  const bodyOnly = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i)?.[1] ?? html;
  const rawStructureSnippet = stripTags(bodyOnly).slice(0, 4500);

  return {
    sourceUrl,
    title,
    description,
    headings,
    links,
    theme,
    buttons,
    forms,
    sections,
    footerText,
    images,
    heroImage,
    logoUrl,
    faviconUrl,
    inlineSvgs,
    widgets,
    designTokens,
    rawStructureSnippet,
    rawStylesSnippet,
  };
}

function buildFallbackHeroVectorSvg(accent: string, isDark: boolean): string {
  const cardBg = isDark ? "#18181b" : "#ffffff";
  const lineBg = isDark ? "#27272a" : "#e2e8f0";
  return `<svg class="hero-vector" viewBox="0 0 420 260" fill="none" xmlns="http://www.w3.org/2000/svg" aria-label="Interactive interface graphic">
    <rect x="10" y="10" width="400" height="240" rx="18" fill="${cardBg}" stroke="${lineBg}" stroke-width="2"/>
    <circle cx="38" cy="34" r="6" fill="#ef4444"/>
    <circle cx="58" cy="34" r="6" fill="#f59e0b"/>
    <circle cx="78" cy="34" r="6" fill="#10b981"/>
    <rect x="28" y="62" width="172" height="16" rx="8" fill="${accent}" fill-opacity="0.22"/>
    <rect x="28" y="88" width="136" height="10" rx="5" fill="${lineBg}"/>
    <rect x="28" y="106" width="154" height="10" rx="5" fill="${lineBg}"/>
    <rect x="28" y="136" width="96" height="30" rx="8" fill="${accent}"/>
    <rect x="228" y="58" width="158" height="166" rx="14" fill="${accent}" fill-opacity="0.1" stroke="${accent}" stroke-opacity="0.35"/>
    <path d="M248 186 L278 148 L308 164 L344 108 L368 126" stroke="${accent}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="344" cy="108" r="7" fill="${accent}"/>
    <circle cx="278" cy="148" r="5" fill="${accent}"/>
  </svg>`;
}

/**
 * Converts an extracted webpage blueprint into an animated, graphic-rich interactive site
 * preserving extracted colors, images, vector graphics, navigation tabs, forms, and detail drawers.
 */
export function buildClonedFilesFromBlueprint(bp: ExtractedPageBlueprint): ProjectFile[] {
  const host = new URL(bp.sourceUrl).hostname;
  const navLabels = bp.links.length > 0 ? bp.links : ["Overview", "Features", "Workspace"];
  const navLinks = navLabels
    .map((label, idx) => `<a href="#sec-${idx}" data-nav="${escapeHtml(label)}">${escapeHtml(label)}</a>`)
    .join("\n        ");

  const heroTitle = bp.headings[0] ?? bp.title;
  const primaryCta = bp.buttons[0] ?? "Get Started";
  const secondaryCta = bp.buttons[1] ?? navLabels[0] ?? "Explore Visuals";

  const baseSections: ExtractedSection[] =
    bp.sections.length > 0
      ? [...bp.sections]
      : (bp.headings.slice(1).length > 0
          ? bp.headings.slice(1)
          : ["Core Interface", "Interactive Workflow", "Fast Responsive Layout"]
        ).map((heading) => ({
          heading,
          paragraphs: [`Interactive module recreated from ${host} (${heading}).`],
          items: [],
        }));

  while (baseSections.length < navLabels.length && baseSections.length < 6) {
    const label = navLabels[baseSections.length] ?? `Section ${baseSections.length + 1}`;
    baseSections.push({
      heading: label,
      paragraphs: [`${label} details and interactive controls cloned from ${host}.`],
      items: [],
    });
  }

  const galleryImages = bp.images.filter((img) => img.role !== "logo").slice(0, 6);

  const cards = baseSections
    .slice(0, 6)
    .map((sec, idx) => {
      const desc =
        sec.paragraphs[0] ?? `Customizable interface block cloned from ${host}.`;
      const listHtml =
        sec.items.length > 0
          ? `<ul class="card-list">${sec.items
              .slice(0, 4)
              .map((item) => `<li>${escapeHtml(item)}</li>`)
              .join("")}</ul>`
          : "";
      const cardImg = galleryImages[idx];
      const svgIcon = bp.inlineSvgs[idx];
      const visualHtml = cardImg
        ? `<div class="card-media"><img src="${escapeHtml(cardImg.url)}" alt="${escapeHtml(cardImg.alt)}" loading="lazy" /></div>`
        : svgIcon
          ? `<div class="card-svg">${svgIcon}</div>`
          : "";
      const slug = sec.heading.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      return `<article id="sec-${idx}" data-section="${escapeHtml(slug)}" class="card reveal-item" style="--delay:${idx * 70}ms" data-title="${escapeHtml(sec.heading.toLowerCase())}">
        ${visualHtml}
        <div class="card-top">
          <span class="tag">0${idx + 1}</span>
          <button type="button" class="inspect-btn" data-inspect="${idx}">Inspect</button>
        </div>
        <h3>${escapeHtml(sec.heading)}</h3>
        <p>${escapeHtml(desc)}</p>
        ${listHtml}
      </article>`;
    })
    .join("\n      ");

  const heroVisual = bp.heroImage
    ? `<div class="hero-media-frame"><img src="${escapeHtml(bp.heroImage)}" alt="${escapeHtml(heroTitle)}" /></div>`
    : `<div class="hero-media-frame">${bp.inlineSvgs[0] ?? buildFallbackHeroVectorSvg(bp.theme.accentColor, bp.theme.isDark)}</div>`;

  const brandBadge = bp.logoUrl
    ? `<img class="brand-logo" src="${escapeHtml(bp.logoUrl)}" alt="${escapeHtml(bp.title)}" />`
    : `<span class="brand-dot" aria-hidden="true"></span>`;

  const activeForm = bp.forms[0];
  const formHtml = `<section class="action-panel">
      <div class="action-copy">
        <h2>${escapeHtml(activeForm ? activeForm.submitLabel : "Try Interactive Controls")}</h2>
        <p>Working form, live filter, modal inspector &amp; animations cloned from ${escapeHtml(host)}.</p>
      </div>
      <form id="clone-form" class="clone-form">
        ${(activeForm?.inputs.slice(0, 3) ?? ["Name or Email"]).map(
          (field) =>
            `<input type="text" required placeholder="${escapeHtml(field)}" aria-label="${escapeHtml(field)}" />`,
        ).join("\n        ")}
        <button type="submit" class="cta">${escapeHtml(activeForm?.submitLabel ?? primaryCta)}</button>
      </form>
    </section>`;

  const borderColor = bp.theme.isDark ? "rgba(255,255,255,0.12)" : "rgba(15,23,42,0.12)";
  const inputBg = bp.theme.isDark ? "rgba(255,255,255,0.05)" : "rgba(15,23,42,0.04)";
  const cardRadius =
    bp.designTokens.borderRadius === "pill"
      ? "20px"
      : bp.designTokens.borderRadius === "sharp"
        ? "6px"
        : "14px";

  return [
    {
      path: "index.html",
      language: "html",
      content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(bp.title)}</title>
</head>
<body>
  <div class="shell">
    <nav class="nav">
      <div class="brand-wrap">
        ${brandBadge}
        <strong class="brand">${escapeHtml(bp.title.slice(0, 36))}</strong>
      </div>
      <div class="links">
        ${navLinks}
      </div>
      <div class="nav-tools">
        <input id="site-search" class="search" type="search" placeholder="Filter sections..." aria-label="Filter sections" />
        <button id="theme-switch" class="cta-ghost btn-sm" type="button">Theme</button>
      </div>
    </nav>
    <header class="hero">
      <div class="hero-copy">
        <span class="pill"><span class="pulse-dot"></span>Cloned from ${escapeHtml(host)}</span>
        <h1>${escapeHtml(heroTitle)}</h1>
        <p>${escapeHtml(bp.description)}</p>
        <div class="hero-actions">
          <button id="primary-cta" class="cta">${escapeHtml(primaryCta)}</button>
          <button id="secondary-cta" class="cta-ghost">${escapeHtml(secondaryCta)}</button>
        </div>
      </div>
      ${heroVisual}
    </header>
    <section id="sections" class="grid">
      ${cards}
    </section>
    ${formHtml}
    <p id="clone-status" class="status" aria-live="polite"></p>
    <footer class="footer">${escapeHtml(bp.footerText)}</footer>
  </div>
  <div id="detail-modal" class="modal hidden" role="dialog" aria-modal="true">
    <div class="modal-card">
      <div class="modal-head">
        <h3 id="modal-title">Section Detail</h3>
        <button id="modal-close" type="button" class="inspect-btn">Close</button>
      </div>
      <p id="modal-body"></p>
    </div>
  </div>
</body>
</html>`,
    },
    {
      path: "styles.css",
      language: "css",
      content: `:root {
  --bg: ${bp.theme.backgroundColor};
  --surface: ${bp.theme.surfaceColor};
  --text: ${bp.theme.textColor};
  --muted: ${bp.theme.mutedColor};
  --accent: ${bp.theme.accentColor};
  --border: ${borderColor};
}
@keyframes fadeSlideUp {
  from { opacity: 0; transform: translateY(14px); }
  to { opacity: 1; transform: translateY(0); }
}
@keyframes pulseRing {
  0%, 100% { transform: scale(1); opacity: 1; }
  50% { transform: scale(1.4); opacity: 0.45; }
}
* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: ${bp.designTokens.fontFamily}; background: var(--bg); color: var(--text); line-height: 1.55; transition: background 0.25s ease, color 0.25s ease; }
body.inverted { filter: invert(0.92) hue-rotate(180deg); }
.shell { max-width: 1120px; margin: 0 auto; padding: 24px 24px 48px; }
.nav { display: flex; justify-content: space-between; align-items: center; gap: 16px; padding-bottom: 24px; flex-wrap: wrap; border-bottom: 1px solid var(--border); }
.brand-wrap { display: flex; align-items: center; gap: 10px; }
.brand-logo { width: 26px; height: 26px; border-radius: 7px; object-fit: cover; border: 1px solid var(--border); }
.brand-dot { width: 12px; height: 12px; border-radius: 999px; background: var(--accent); display: inline-block; }
.brand { font-size: 1.05rem; letter-spacing: -0.02em; }
.links { display: flex; gap: 18px; flex-wrap: wrap; }
.links a { color: var(--muted); text-decoration: none; font-size: 0.9rem; font-weight: 500; transition: color 0.18s ease; }
.links a:hover { color: var(--accent); }
.nav-tools { display: flex; align-items: center; gap: 8px; }
.search { padding: 7px 12px; border-radius: 8px; border: 1px solid var(--border); background: ${inputBg}; color: var(--text); font-size: 0.85rem; min-width: 165px; }
.hero { display: grid; grid-template-columns: 1.15fr 0.85fr; align-items: center; gap: 28px; padding: 40px 0 36px; animation: fadeSlideUp 0.55s ease both; }
.pill { display: inline-flex; align-items: center; gap: 8px; padding: 4px 12px; border-radius: 999px; font-size: 0.78rem; background: color-mix(in srgb, var(--accent) 16%, transparent); color: var(--accent); border: 1px solid color-mix(in srgb, var(--accent) 35%, transparent); margin-bottom: 14px; font-weight: 600; }
.pulse-dot { width: 7px; height: 7px; border-radius: 999px; background: var(--accent); animation: pulseRing 2s infinite; }
.hero h1 { font-size: clamp(1.9rem, 3.6vw, 2.85rem); letter-spacing: -0.03em; margin-bottom: 12px; line-height: 1.12; }
.hero p { color: var(--muted); max-width: 580px; margin-bottom: 22px; font-size: 0.98rem; }
.hero-actions { display: flex; gap: 12px; flex-wrap: wrap; }
.hero-media-frame { background: var(--surface); border: 1px solid var(--border); border-radius: ${cardRadius}; padding: 10px; overflow: hidden; box-shadow: 0 18px 42px rgba(0,0,0,0.16); }
.hero-media-frame img, .hero-vector { width: 100%; max-height: 250px; object-fit: cover; border-radius: 10px; display: block; }
.cta { background: var(--accent); color: #ffffff; border: none; padding: 10px 20px; border-radius: 9px; font-weight: 600; cursor: pointer; font-size: 0.9rem; transition: transform 0.16s ease, opacity 0.16s ease; }
.cta:hover { transform: translateY(-1px); opacity: 0.94; }
.cta-ghost { background: transparent; color: var(--text); border: 1px solid var(--border); padding: 10px 20px; border-radius: 9px; font-weight: 500; cursor: pointer; font-size: 0.9rem; }
.btn-sm { padding: 7px 12px; font-size: 0.8rem; }
.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr)); gap: 16px; margin-top: 10px; }
.card { background: var(--surface); border: 1px solid var(--border); border-radius: ${cardRadius}; padding: 18px; transition: transform 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease; animation: fadeSlideUp 0.5s ease var(--delay, 0ms) both; }
.card:hover { transform: translateY(-4px); border-color: var(--accent); box-shadow: 0 12px 26px rgba(0,0,0,0.12); }
.card-media img { width: 100%; height: 132px; object-fit: cover; border-radius: 10px; margin-bottom: 12px; display: block; border: 1px solid var(--border); }
.card-svg { width: 38px; height: 38px; color: var(--accent); margin-bottom: 10px; }
.card-svg svg { width: 100%; height: 100%; }
.card-top { display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; }
.tag { font-size: 0.75rem; color: var(--accent); font-weight: 700; }
.inspect-btn { border: 1px solid var(--border); background: ${inputBg}; color: var(--text); font-size: 0.74rem; padding: 3px 9px; border-radius: 6px; cursor: pointer; }
.card h3 { font-size: 1rem; margin-bottom: 6px; }
.card p { font-size: 0.88rem; color: var(--muted); }
.card-list { margin-top: 10px; padding-left: 16px; font-size: 0.83rem; color: var(--muted); display: grid; gap: 4px; }
.action-panel { margin-top: 28px; background: var(--surface); border: 1px solid var(--border); border-radius: ${cardRadius}; padding: 22px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 16px; }
.action-copy h2 { font-size: 1.05rem; margin-bottom: 4px; }
.action-copy p { font-size: 0.86rem; color: var(--muted); }
.clone-form { display: flex; gap: 8px; flex-wrap: wrap; flex: 1; justify-content: flex-end; }
.clone-form input { padding: 9px 12px; border-radius: 8px; border: 1px solid var(--border); background: ${inputBg}; color: var(--text); font-size: 0.86rem; min-width: 150px; }
.status { text-align: center; margin-top: 18px; color: var(--accent); font-size: 0.88rem; min-height: 22px; font-weight: 500; }
.footer { margin-top: 36px; padding-top: 18px; border-top: 1px solid var(--border); text-align: center; font-size: 0.82rem; color: var(--muted); }
.modal { position: fixed; inset: 0; background: rgba(0,0,0,0.62); display: flex; align-items: center; justify-content: center; padding: 20px; z-index: 40; }
.modal.hidden { display: none; }
.modal-card { width: 100%; max-width: 440px; background: var(--surface); border: 1px solid var(--border); border-radius: ${cardRadius}; padding: 22px; animation: fadeSlideUp 0.25s ease both; }
.modal-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; }
.modal-card p { font-size: 0.9rem; color: var(--muted); }
@media (max-width: 820px) { .hero { grid-template-columns: 1fr; } }`,
    },
    {
      path: "app.js",
      language: "ts",
      content: `const statusEl = document.getElementById("clone-status");
const primaryBtn = document.getElementById("primary-cta");
const secondaryBtn = document.getElementById("secondary-cta");
const searchInput = document.getElementById("site-search");
const themeSwitch = document.getElementById("theme-switch");
const cloneForm = document.getElementById("clone-form");
const cards = Array.from(document.querySelectorAll(".card"));
const modal = document.getElementById("detail-modal");
const modalTitle = document.getElementById("modal-title");
const modalBody = document.getElementById("modal-body");

function setStatus(msg) {
  if (statusEl) statusEl.textContent = msg;
}

if (primaryBtn) {
  primaryBtn.addEventListener("click", () => {
    setStatus("Action triggered — workflow ready.");
    const formEl = document.getElementById("clone-form");
    if (formEl) formEl.scrollIntoView({ behavior: "smooth" });
  });
}

if (secondaryBtn) {
  secondaryBtn.addEventListener("click", () => {
    setStatus("Exploring interactive cloned sections.");
    const secEl = document.getElementById("sections");
    if (secEl) secEl.scrollIntoView({ behavior: "smooth" });
  });
}

if (themeSwitch) {
  themeSwitch.addEventListener("click", () => {
    document.body.classList.toggle("inverted");
    setStatus("Switched visual contrast mode.");
  });
}

document.querySelectorAll("[data-inspect]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const card = btn.closest(".card");
    if (!card || !modal || !modalTitle || !modalBody) return;
    modalTitle.textContent = card.querySelector("h3")?.textContent || "Module Detail";
    modalBody.textContent = card.querySelector("p")?.textContent || "";
    modal.classList.remove("hidden");
  });
});

document.getElementById("modal-close")?.addEventListener("click", () => {
  modal?.classList.add("hidden");
});

modal?.addEventListener("click", (e) => {
  if (e.target === modal) modal.classList.add("hidden");
});

if (searchInput) {
  searchInput.addEventListener("input", (e) => {
    const q = e.target.value.trim().toLowerCase();
    let visible = 0;
    cards.forEach((card) => {
      const text = card.textContent.toLowerCase();
      const show = !q || text.includes(q);
      card.style.display = show ? "" : "none";
      if (show) visible++;
    });
    setStatus(q ? visible + " matching section(s) found." : "");
  });
}

if (cloneForm) {
  cloneForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const values = Array.from(cloneForm.querySelectorAll("input")).map((i) => i.value.trim()).filter(Boolean);
    setStatus("Submitted: " + (values.join(" • ") || "Request received!"));
    cloneForm.reset();
  });
}`,
    },
  ];
}

async function readResponseWithLimit(response: Response, maxBytes: number): Promise<string> {
  if (!response.body) {
    return (await response.text()).slice(0, maxBytes);
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let result = "";
  let total = 0;

  while (total < maxBytes) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      result += decoder.decode(value, { stream: true });
    }
  }
  try {
    await reader.cancel();
  } catch {
    // Ignore reader cancel errors
  }
  return result.slice(0, maxBytes);
}

/**
 * Fetches and extracts a rich blueprint from a public URL with strict SSRF protection,
 * safe redirect validation (re-checking DNS on every hop), streaming size caps, and caching.
 */
export async function fetchPublicUrlBlueprint(rawUrl: string): Promise<ExtractedPageBlueprint> {
  const initialCheck = validateExternalCloneUrl(rawUrl);
  if (!initialCheck.valid || !initialCheck.normalizedUrl) {
    throw new Error(initialCheck.reason ?? "Invalid URL.");
  }

  const cached = BLUEPRINT_CACHE.get(initialCheck.normalizedUrl);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.blueprint;
  }

  let currentUrl = initialCheck.normalizedUrl;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);

  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      await assertSafePublicDns(currentUrl);

      const response = await fetch(currentUrl, {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "User-Agent":
            "Mozilla/5.0 (compatible; UniversalAppBuilder-Cloner/3.0; +https://universal-app-builder-teal.vercel.app)",
          Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        },
      });

      if (response.status >= 300 && response.status < 400) {
        const location = response.headers.get("location");
        if (!location || hop === MAX_REDIRECTS) {
          throw new Error("Too many redirects while fetching target URL.");
        }
        const resolved = new URL(location, currentUrl).toString();
        const hopCheck = validateExternalCloneUrl(resolved);
        if (!hopCheck.valid || !hopCheck.normalizedUrl) {
          throw new Error(hopCheck.reason ?? "Unsafe redirect target blocked.");
        }
        currentUrl = hopCheck.normalizedUrl;
        continue;
      }

      if (!response.ok) {
        throw new Error(`Target site responded with HTTP ${response.status}.`);
      }

      const contentType = response.headers.get("content-type") ?? "";
      if (!contentType.includes("text/html") && !contentType.includes("application/xhtml+xml")) {
        throw new Error("Target URL must return an HTML webpage.");
      }

      const rawText = await readResponseWithLimit(response, MAX_HTML_BYTES);
      const blueprint = extractBlueprintFromHtml(currentUrl, rawText);
      BLUEPRINT_CACHE.set(initialCheck.normalizedUrl, {
        expiresAt: Date.now() + CACHE_TTL_MS,
        blueprint,
      });
      return blueprint;
    }

    throw new Error("Unable to resolve target URL.");
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error("Timed out fetching target URL (6s limit).");
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Builds a domain-aware synthetic blueprint when a public URL passes SSRF/DNS validation
 * but refuses automated HTML scraping (e.g. HTTP 403/429 Cloudflare or empty SPA shell).
 */
export function buildSyntheticUrlBlueprint(normalizedUrl: string): ExtractedPageBlueprint {
  const host = new URL(normalizedUrl).hostname.replace(/^www\./i, "");
  const brand = host.split(".")[0] ?? host;
  const label = brand.charAt(0).toUpperCase() + brand.slice(1);
  const lowerHost = host.toLowerCase();
  const isFoodOrStore = /(foodpanda|ubereats|doordash|shopify|amazon|store|shop|menu|zomato|swiggy)/i.test(lowerHost);
  const isMedia = /(spotify|youtube|netflix|soundcloud|music|twitch)/i.test(lowerHost);
  const isDark = isMedia;

  return {
    sourceUrl: normalizedUrl,
    title: `${label} — Interactive Web Clone`,
    description: `High-fidelity interface, working functionality, vector graphics, images, and smooth motion modeled after ${host}.`,
    headings: [label, `Explore ${label}`, `Interactive ${label} Workspace`],
    links: isFoodOrStore
      ? ["Restaurants", "Deals", "Cart", "Track Order"]
      : isMedia
        ? ["Home", "Browse", "Library", "Queue"]
        : ["Overview", "Features", "Dashboard", "Contact"],
    theme: isDark
      ? {
          backgroundColor: "#09090b",
          surfaceColor: "#18181b",
          textColor: "#f4f4f5",
          mutedColor: "#a1a1aa",
          accentColor: "#10b981",
          isDark: true,
        }
      : {
          backgroundColor: "#f8fafc",
          surfaceColor: "#ffffff",
          textColor: "#0f172a",
          mutedColor: "#475569",
          accentColor: isFoodOrStore ? "#ec4899" : "#2563eb",
          isDark: false,
        },
    buttons: ["Get Started", "Explore Live Demo"],
    forms: [{ inputs: ["Search or Email"], submitLabel: "Go" }],
    sections: [],
    footerText: `${label} Interactive Clone`,
    images: [],
    inlineSvgs: [],
    widgets: isFoodOrStore ? ["search", "cart", "tabs", "modals"] : isMedia ? ["search", "media", "tabs"] : ["search", "tabs", "modals"],
    designTokens: {
      fontFamily: "system-ui, -apple-system, sans-serif",
      borderRadius: "rounded",
      hasAnimations: true,
      layoutArchetype: isFoodOrStore ? "storefront" : isMedia ? "media" : "landing",
      keyframesSnippet: "",
    },
    rawStructureSnippet: `Full replica requested for ${normalizedUrl} (${host}).`,
    rawStylesSnippet: "",
  };
}

/**
 * Safely fetches a public webpage (blocking SSRF and unsafe redirects) and returns cloned starter files.
 */
export async function clonePublicUrlToFiles(rawUrl: string): Promise<{
  blueprint: ExtractedPageBlueprint;
  files: ProjectFile[];
}> {
  const blueprint = await fetchPublicUrlBlueprint(rawUrl);
  return {
    blueprint,
    files: buildClonedFilesFromBlueprint(blueprint),
  };
}
