import { assertSafePublicDns, validateExternalCloneUrl } from "@/lib/security/ssrf";
import type { ProjectFile } from "@/lib/validation/project";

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
  rawStructureSnippet: string;
  rawStylesSnippet: string;
}

export interface AppClonePreset {
  id: string;
  name: string;
  category: string;
  summary: string;
  prompt: string;
}

export const APP_CLONE_PRESETS: readonly AppClonePreset[] = [
  {
    id: "spotify",
    name: "Spotify Music Player",
    category: "Media",
    summary: "Sidebar playlists, track search, queue, play/pause controls & volume bar.",
    prompt:
      "Clone Spotify Web Player: sleek dark sidebar with library & playlists, top search bar filtering tracks/artists live, album grid, interactive track list where clicking any song plays it in the bottom sticky player bar with real play/pause toggle, next/previous track, simulated progress scrubber, liked tracks toggle, and queue view.",
  },
  {
    id: "notion",
    name: "Notion Docs Workspace",
    category: "Productivity",
    summary: "Collapsible page tree, rich live markdown/block editor, tags & local save.",
    prompt:
      "Clone Notion workspace app: left sidebar listing workspace pages with + New Page button and search filter, clean page header with editable title and icon picker, block-style editor with quick slash templates (Heading, Todo list, Callout, Code block), instant live word count, dark/light theme switch, and persistent state.",
  },
  {
    id: "trello",
    name: "Trello Kanban Board",
    category: "Project Management",
    summary: "Interactive columns (Backlog, Doing, Done), card creation, labels & move controls.",
    prompt:
      "Clone Trello Kanban board app: board header with filter by priority/search, horizontal scrollable columns (To Do, In Progress, Review, Done), add-card form per column, card detail modal to edit title/description/priority/checklist, and one-click move-left/move-right/drag buttons between columns with live column counts.",
  },
  {
    id: "slack",
    name: "Slack Team Chat",
    category: "Messaging",
    summary: "Channels & DMs sidebar, live message feed, thread replies & emoji reactions.",
    prompt:
      "Clone Slack team messaging app: left channel & DM switcher (#general, #engineering, #design, plus DMs with unread counts), search messages bar, live message timeline with avatars and timestamps, working message composer, quick emoji reaction counters, and interactive right-side thread panel.",
  },
  {
    id: "instagram",
    name: "Instagram Feed",
    category: "Social",
    summary: "Stories tray, photo cards, double-tap/heart likes, live comments & bookmarks.",
    prompt:
      "Clone Instagram web app: clean left nav (Home, Explore, Saved, Create Post), top interactive stories ring modal viewer, rich social post feed with gradients/artwork cards, interactive heart like counters, live comment box per post, bookmark saving tab, and create-post modal that adds new posts to the feed.",
  },
  {
    id: "tracker",
    name: "Stripe Billing & CRM",
    category: "Business",
    summary: "Revenue KPIs, searchable customer table, invoice generator & status filters.",
    prompt:
      "Clone Stripe & SaaS billing dashboard app: clean top nav & sidebar, MRR/Active Customers/Churn KPI cards, interactive bar chart built with pure CSS/SVG, searchable and status-filterable customer & invoice table (Paid, Pending, Overdue), slide-over customer detail drawer, and Create Invoice modal.",
  },
];

export function findAppPreset(idOrName: string): AppClonePreset | undefined {
  const normalized = idOrName.trim().toLowerCase();
  return APP_CLONE_PRESETS.find(
    (preset) =>
      preset.id === normalized || preset.name.toLowerCase() === normalized,
  );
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

function extractThemeFromHtml(html: string): ExtractedTheme {
  const styleBlocks: string[] = [];
  const styleRegex = /<style[^>]*>([\s\S]*?)<\/style>/gi;
  let styleMatch: RegExpExecArray | null;
  while ((styleMatch = styleRegex.exec(html)) !== null && styleBlocks.length < 4) {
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

  if (darkHint) {
    return {
      backgroundColor: bodyBg?.startsWith("#") ? bodyBg : "#09090b",
      surfaceColor: "#18181b",
      textColor: "#f4f4f5",
      mutedColor: "#a1a1aa",
      accentColor: accentCandidate.startsWith("#") ? accentCandidate : "#6366f1",
      isDark: true,
    };
  }

  return {
    backgroundColor: bodyBg?.startsWith("#") ? bodyBg : "#f8fafc",
    surfaceColor: "#ffffff",
    textColor: "#0f172a",
    mutedColor: "#475569",
    accentColor: accentCandidate.startsWith("#") ? accentCandidate : "#4f46e5",
    isDark: false,
  };
}

/**
 * Extracts a rich structural & visual blueprint (theme, nav, headings, sections, buttons, forms) from HTML.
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
  while ((match = headingRegex.exec(html)) !== null && headings.length < 6) {
    const clean = stripTags(match[1] ?? "");
    if (clean.length >= 3 && !headings.includes(clean)) {
      headings.push(clean.slice(0, 90));
    }
  }

  const links: string[] = [];
  const linkRegex = /<a[^>]*>([\s\S]*?)<\/a>/gi;
  while ((match = linkRegex.exec(html)) !== null && links.length < 5) {
    const clean = stripTags(match[1] ?? "");
    if (clean.length >= 2 && clean.length <= 24 && !links.includes(clean)) {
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

  // Fallback section extraction from top paragraphs if <section>/<article> tags weren't used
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
    stripTags(footerMatch?.[1] ?? "").slice(0, 160) || `${title} — Built cleanly for web`;

  const theme = extractThemeFromHtml(html);

  const rawStylesMatch = html.match(/<style[^>]*>([\s\S]*?)<\/style>/gi) ?? [];
  const rawStylesSnippet = rawStylesMatch
    .map((s) => s.replace(/<\/?style[^>]*>/gi, "").trim())
    .join("\n")
    .slice(0, 2500);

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
    rawStructureSnippet,
    rawStylesSnippet,
  };
}

/**
 * Converts an extracted webpage blueprint into an interactive multi-section website
 * preserving extracted colors, typography tone, navigation, forms, and content sections.
 */
export function buildClonedFilesFromBlueprint(bp: ExtractedPageBlueprint): ProjectFile[] {
  const host = new URL(bp.sourceUrl).hostname;
  const navLabels = bp.links.length > 0 ? bp.links : ["Overview", "Features", "Workspace"];
  const navLinks = navLabels
    .map((label, idx) => `<a href="#sec-${idx}" data-nav="${escapeHtml(label)}">${escapeHtml(label)}</a>`)
    .join("\n        ");

  const heroTitle = bp.headings[0] ?? bp.title;
  const primaryCta = bp.buttons[0] ?? "Get Started";
  const secondaryCta = bp.buttons[1] ?? navLabels[0] ?? "Learn More";

  const sourceSections: ExtractedSection[] =
    bp.sections.length > 0
      ? bp.sections
      : (bp.headings.slice(1).length > 0
          ? bp.headings.slice(1)
          : ["Core Interface", "Interactive Workflow", "Fast Responsive Layout"]
        ).map((heading) => ({
          heading,
          paragraphs: [`Interactive module recreated from ${host} (${heading}).`],
          items: [],
        }));

  const cards = sourceSections
    .slice(0, 6)
    .map((sec, idx) => {
      const desc =
        sec.paragraphs[0] ??
        `Customizable interface block cloned from ${host}.`;
      const listHtml =
        sec.items.length > 0
          ? `<ul class="card-list">${sec.items
              .slice(0, 4)
              .map((item) => `<li>${escapeHtml(item)}</li>`)
              .join("")}</ul>`
          : "";
      return `<article id="sec-${idx}" class="card" data-title="${escapeHtml(sec.heading.toLowerCase())}">
        <span class="tag">0${idx + 1}</span>
        <h3>${escapeHtml(sec.heading)}</h3>
        <p>${escapeHtml(desc)}</p>
        ${listHtml}
      </article>`;
    })
    .join("\n      ");

  const activeForm = bp.forms[0];
  const formHtml = `<section class="action-panel">
      <div class="action-copy">
        <h2>${escapeHtml(activeForm ? activeForm.submitLabel : "Try Interactive Controls")}</h2>
        <p>Working form &amp; live preview cloned from ${escapeHtml(host)}.</p>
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
      <strong class="brand">${escapeHtml(bp.title.slice(0, 36))}</strong>
      <div class="links">
        ${navLinks}
      </div>
      <input id="site-search" class="search" type="search" placeholder="Filter sections..." aria-label="Filter sections" />
    </nav>
    <header class="hero">
      <span class="pill">Cloned from ${escapeHtml(host)}</span>
      <h1>${escapeHtml(heroTitle)}</h1>
      <p>${escapeHtml(bp.description)}</p>
      <div class="hero-actions">
        <button id="primary-cta" class="cta">${escapeHtml(primaryCta)}</button>
        <button id="secondary-cta" class="cta-ghost">${escapeHtml(secondaryCta)}</button>
      </div>
    </header>
    <section id="sections" class="grid">
      ${cards}
    </section>
    ${formHtml}
    <p id="clone-status" class="status" aria-live="polite"></p>
    <footer class="footer">${escapeHtml(bp.footerText)}</footer>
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
* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: system-ui, -apple-system, sans-serif; background: var(--bg); color: var(--text); line-height: 1.55; }
.shell { max-width: 1040px; margin: 0 auto; padding: 28px 24px 48px; }
.nav { display: flex; justify-content: space-between; align-items: center; gap: 16px; padding-bottom: 36px; flex-wrap: wrap; border-bottom: 1px solid var(--border); }
.brand { font-size: 1.05rem; letter-spacing: -0.02em; }
.links { display: flex; gap: 18px; flex-wrap: wrap; }
.links a { color: var(--muted); text-decoration: none; font-size: 0.9rem; font-weight: 500; }
.links a:hover { color: var(--text); }
.search { padding: 7px 12px; border-radius: 8px; border: 1px solid var(--border); background: ${inputBg}; color: var(--text); font-size: 0.85rem; min-width: 170px; }
.hero { text-align: center; padding: 48px 0 42px; }
.pill { display: inline-block; padding: 4px 12px; border-radius: 999px; font-size: 0.78rem; background: color-mix(in srgb, var(--accent) 16%, transparent); color: var(--accent); border: 1px solid color-mix(in srgb, var(--accent) 35%, transparent); margin-bottom: 16px; font-weight: 600; }
.hero h1 { font-size: clamp(1.9rem, 4vw, 3rem); letter-spacing: -0.03em; margin-bottom: 12px; line-height: 1.12; }
.hero p { color: var(--muted); max-width: 640px; margin: 0 auto 24px; font-size: 1rem; }
.hero-actions { display: flex; justify-content: center; gap: 12px; flex-wrap: wrap; }
.cta { background: var(--accent); color: #ffffff; border: none; padding: 10px 20px; border-radius: 8px; font-weight: 600; cursor: pointer; font-size: 0.9rem; }
.cta-ghost { background: transparent; color: var(--text); border: 1px solid var(--border); padding: 10px 20px; border-radius: 8px; font-weight: 500; cursor: pointer; font-size: 0.9rem; }
.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 16px; margin-top: 12px; }
.card { background: var(--surface); border: 1px solid var(--border); border-radius: 14px; padding: 20px; transition: transform 0.15s ease; }
.card:hover { transform: translateY(-2px); }
.tag { font-size: 0.75rem; color: var(--accent); font-weight: 700; }
.card h3 { font-size: 1rem; margin: 8px 0 6px; }
.card p { font-size: 0.88rem; color: var(--muted); }
.card-list { margin-top: 10px; padding-left: 16px; font-size: 0.83rem; color: var(--muted); display: grid; gap: 4px; }
.action-panel { margin-top: 28px; background: var(--surface); border: 1px solid var(--border); border-radius: 14px; padding: 22px; display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 16px; }
.action-copy h2 { font-size: 1.05rem; margin-bottom: 4px; }
.action-copy p { font-size: 0.86rem; color: var(--muted); }
.clone-form { display: flex; gap: 8px; flex-wrap: wrap; flex: 1; justify-content: flex-end; }
.clone-form input { padding: 9px 12px; border-radius: 8px; border: 1px solid var(--border); background: ${inputBg}; color: var(--text); font-size: 0.86rem; min-width: 150px; }
.status { text-align: center; margin-top: 18px; color: var(--accent); font-size: 0.88rem; min-height: 22px; font-weight: 500; }
.footer { margin-top: 36px; padding-top: 18px; border-top: 1px solid var(--border); text-align: center; font-size: 0.82rem; color: var(--muted); }`,
    },
    {
      path: "app.js",
      language: "ts",
      content: `const statusEl = document.getElementById("clone-status");
const primaryBtn = document.getElementById("primary-cta");
const secondaryBtn = document.getElementById("secondary-cta");
const searchInput = document.getElementById("site-search");
const cloneForm = document.getElementById("clone-form");
const cards = Array.from(document.querySelectorAll(".card"));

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
    setStatus("Viewing cloned interface sections.");
  });
}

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
  const timeout = setTimeout(() => controller.abort(), 7000);

  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      await assertSafePublicDns(currentUrl);

      const response = await fetch(currentUrl, {
        method: "GET",
        redirect: "manual",
        signal: controller.signal,
        headers: {
          "User-Agent": "UniversalAppBuilder-Cloner/2.0",
          Accept: "text/html,application/xhtml+xml",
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
      throw new Error("Timed out fetching target URL (7s limit).");
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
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
