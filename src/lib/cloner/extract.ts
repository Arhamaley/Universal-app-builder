import { assertSafePublicDns, validateExternalCloneUrl } from "@/lib/security/ssrf";
import type { ProjectFile } from "@/lib/validation/project";

export interface ExtractedPageBlueprint {
  sourceUrl: string;
  title: string;
  description: string;
  headings: string[];
  links: string[];
}

function stripTags(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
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

/**
 * Extracts a clean structural blueprint (title, description, headings, nav links) from raw HTML.
 */
export function extractBlueprintFromHtml(
  sourceUrl: string,
  html: string,
): ExtractedPageBlueprint {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = stripTags(titleMatch?.[1] ?? "") || new URL(sourceUrl).hostname;

  const descMatch =
    html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i) ??
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i);
  const description =
    stripTags(descMatch?.[1] ?? "") ||
    `Cloned layout blueprint inspired by ${new URL(sourceUrl).hostname}.`;

  const headings: string[] = [];
  const headingRegex = /<h[12][^>]*>([\s\S]*?)<\/h[12]>/gi;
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

  return { sourceUrl, title, description, headings, links };
}

/**
 * Converts an extracted webpage blueprint into editable starter files for the Builder Studio.
 */
export function buildClonedFilesFromBlueprint(bp: ExtractedPageBlueprint): ProjectFile[] {
  const navLinks = (bp.links.length > 0 ? bp.links : ["Overview", "Features", "Pricing"])
    .map((label) => `<a href="#sections">${escapeHtml(label)}</a>`)
    .join("\n        ");

  const heroTitle = bp.headings[0] ?? bp.title;
  const sectionHeadings = bp.headings.slice(1);
  const cards = (
    sectionHeadings.length > 0
      ? sectionHeadings
      : ["Core Value Proposition", "Fast Self-Serve Setup", "Built-in Security"]
  )
    .map(
      (heading, idx) =>
        `<article class="card">
        <span class="tag">0${idx + 1}</span>
        <h3>${escapeHtml(heading)}</h3>
        <p>Customizable section cloned from ${escapeHtml(new URL(bp.sourceUrl).hostname)}.</p>
      </article>`,
    )
    .join("\n      ");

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
      <strong class="brand">${escapeHtml(bp.title.slice(0, 32))}</strong>
      <div class="links">
        ${navLinks}
      </div>
    </nav>
    <header class="hero">
      <span class="pill">Cloned Layout Blueprint</span>
      <h1>${escapeHtml(heroTitle)}</h1>
      <p>${escapeHtml(bp.description)}</p>
      <button id="primary-cta" class="cta">Get Started</button>
    </header>
    <section id="sections" class="grid">
      ${cards}
    </section>
    <p id="clone-status" class="status" aria-live="polite"></p>
  </div>
</body>
</html>`,
    },
    {
      path: "styles.css",
      language: "css",
      content: `* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: system-ui, -apple-system, sans-serif; background: #09090b; color: #fafafa; line-height: 1.5; }
.shell { max-width: 960px; margin: 0 auto; padding: 28px 24px; }
.nav { display: flex; justify-content: space-between; align-items: center; gap: 16px; padding-bottom: 40px; flex-wrap: wrap; }
.brand { font-size: 1.05rem; letter-spacing: -0.02em; }
.links { display: flex; gap: 18px; flex-wrap: wrap; }
.links a { color: #a1a1aa; text-decoration: none; font-size: 0.9rem; }
.hero { text-align: center; padding: 36px 0 44px; }
.pill { display: inline-block; padding: 4px 12px; border-radius: 999px; font-size: 0.78rem; background: rgba(99,102,241,0.16); color: #a5b4fc; border: 1px solid rgba(99,102,241,0.35); margin-bottom: 16px; }
.hero h1 { font-size: clamp(1.9rem, 4vw, 2.8rem); letter-spacing: -0.03em; margin-bottom: 12px; }
.hero p { color: #a1a1aa; max-width: 600px; margin: 0 auto 22px; }
.cta { background: #6366f1; color: #ffffff; border: none; padding: 10px 20px; border-radius: 8px; font-weight: 600; cursor: pointer; }
.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 16px; }
.card { background: #18181b; border: 1px solid #27272a; border-radius: 12px; padding: 20px; }
.tag { font-size: 0.75rem; color: #818cf8; font-weight: 700; }
.card h3 { font-size: 1rem; margin: 8px 0 6px; }
.card p { font-size: 0.88rem; color: #a1a1aa; }
.status { text-align: center; margin-top: 20px; color: #a5b4fc; font-size: 0.88rem; min-height: 20px; }`,
    },
    {
      path: "app.js",
      language: "ts",
      content: `const cta = document.getElementById("primary-cta");
const statusEl = document.getElementById("clone-status");
if (cta && statusEl) {
  cta.addEventListener("click", () => {
    statusEl.textContent = "Cloned CTA triggered — ready for customization!";
  });
}`,
    },
  ];
}

/**
 * Safely fetches a public webpage (blocking SSRF and redirects) and returns cloned starter files.
 */
export async function clonePublicUrlToFiles(rawUrl: string): Promise<{
  blueprint: ExtractedPageBlueprint;
  files: ProjectFile[];
}> {
  const check = validateExternalCloneUrl(rawUrl);
  if (!check.valid || !check.normalizedUrl) {
    throw new Error(check.reason ?? "Invalid URL.");
  }

  await assertSafePublicDns(check.normalizedUrl);

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);

  try {
    const response = await fetch(check.normalizedUrl, {
      method: "GET",
      redirect: "error", // Prevent 302 redirects to internal/private IPs
      signal: controller.signal,
      headers: {
        "User-Agent": "UniversalAppBuilder-Cloner/1.0",
        Accept: "text/html,application/xhtml+xml",
      },
    });

    if (!response.ok) {
      throw new Error(`Target site responded with HTTP ${response.status}.`);
    }

    const contentType = response.headers.get("content-type") ?? "";
    if (!contentType.includes("text/html") && !contentType.includes("application/xhtml+xml")) {
      throw new Error("Target URL must return an HTML webpage.");
    }

    const rawText = (await response.text()).slice(0, 512_000);
    const blueprint = extractBlueprintFromHtml(check.normalizedUrl, rawText);
    return {
      blueprint,
      files: buildClonedFilesFromBlueprint(blueprint),
    };
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new Error("Timed out fetching target URL (5s limit).");
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}
