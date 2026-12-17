import vm from "node:vm";
import { z } from "zod";
import {
  buildAnalyticsDashboardCloneFiles,
  buildMediaPlayerCloneFiles,
  buildStorefrontCloneFiles,
} from "@/lib/ai/rich-archetypes";
import {
  buildClonedFilesFromBlueprint,
  type ExtractedPageBlueprint,
} from "@/lib/cloner/extract";
import { getActiveGeminiModel } from "@/lib/db/config";
import { ProjectFileSchema, type ProjectFile } from "@/lib/validation/project";

export interface GenerationResult {
  files: ProjectFile[];
  summary: string;
  modelName: string;
  mode: "gemini" | "local_engine";
  inputTokens: number;
  outputTokens: number;
  creditsCharged: number;
}

const GeminiResponseSchema = z.object({
  summary: z.string().min(1).max(200),
  files: z.array(ProjectFileSchema).min(1).max(20),
});

export const GEMINI_FALLBACK_MODELS = [
  "gemini-flash-lite-latest",
  "gemini-3.5-flash-lite",
  "gemini-3.1-flash-lite",
] as const;

const RETRYABLE_STATUS_CODES = new Set([400, 404, 429, 500, 502, 503, 504]);
const MODEL_COOLDOWN_UNTIL = new Map<string, number>();
const TOTAL_GENERATION_BUDGET_MS = 38_000;

function getModelTimeoutMs(modelName: string, remainingBudgetMs: number): number {
  const baseMs = modelName === "gemini-flash-lite-latest" ? 22_000 : 15_000;
  return Math.max(4_000, Math.min(baseMs, remainingBudgetMs));
}

function inferFileLanguage(path: string): ProjectFile["language"] {
  if (path.endsWith(".css")) return "css";
  if (path.endsWith(".html")) return "html";
  if (path.endsWith(".json")) return "json";
  if (path.endsWith(".md")) return "md";
  if (path.endsWith(".tsx")) return "tsx";
  return "ts";
}

/**
 * Parses `===SUMMARY===` and `===FILE:path===` blocks (fast, unescaped format)
 * or falls back to JSON extraction if the model responded with JSON.
 */
export function parseGeneratedOutput(
  rawText: string,
): z.infer<typeof GeminiResponseSchema> {
  if (rawText.includes("===FILE:")) {
    const summaryMatch = rawText.match(/===SUMMARY===\s*([\s\S]*?)(?====FILE:)/i);
    const summary = summaryMatch?.[1]?.trim().slice(0, 200) || "Generated application";

    const fileRegex = /===FILE:([^\n=]+)===\r?\n([\s\S]*?)(?=(?:===FILE:|===END===|$))/g;
    const files: ProjectFile[] = [];
    let match: RegExpExecArray | null;
    while ((match = fileRegex.exec(rawText)) !== null) {
      const filePath = match[1]?.trim();
      const content = (match[2] ?? "").replace(/\r?\n$/, "");
      if (filePath && content.trim().length > 0) {
        files.push(
          ProjectFileSchema.parse({
            path: filePath,
            language: inferFileLanguage(filePath),
            content,
          }),
        );
      }
    }

    if (files.length > 0) {
      const htmlFile = files.find((f) => f.path === "index.html" || f.language === "html");
      if (
        htmlFile &&
        !rawText.includes("===END===") &&
        !/<\/body>/i.test(htmlFile.content)
      ) {
        throw new Error("Truncated HTML output missing closing </body> tag.");
      }
      for (const jsFile of files) {
        if (jsFile.path.endsWith(".js") && !rawText.includes("===END===")) {
          // Validate completeness if stream stopped before ===END===
          new vm.Script(jsFile.content);
        } else if (jsFile.path.endsWith(".js")) {
          new vm.Script(jsFile.content);
        }
      }
      const hasCss = files.some((f) => f.path.endsWith(".css"));
      if (!hasCss && htmlFile && !/<style[\s>]/i.test(htmlFile.content)) {
        files.push({
          path: "styles.css",
          language: "css",
          content:
            "*,*::before,*::after{box-sizing:border-box}body{margin:0;font-family:system-ui,-apple-system,sans-serif;background:#09090b;color:#f4f4f5;line-height:1.6}a{color:#60a5fa}button,input,textarea{font:inherit}",
        });
      }
      return { summary, files };
    }
  }

  return GeminiResponseSchema.parse(extractJsonFromModelText(rawText));
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function deriveTitleFromPrompt(prompt: string): string {
  const cleaned = prompt
    .replace(/^(build|create|make|design|generate)\s+(a|an|me|the)?\s*/i, "")
    .replace(/[.!?]+$/, "")
    .trim();
  if (!cleaned) return "Modern Web Application";
  return cleaned
    .split(/\s+/)
    .slice(0, 6)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function detectAccentColor(prompt: string): { primary: string; soft: string } | null {
  const lower = prompt.toLowerCase();
  if (lower.includes("emerald") || lower.includes("green")) {
    return { primary: "#10b981", soft: "rgba(16,185,129,0.16)" };
  }
  if (lower.includes("blue") || lower.includes("ocean")) {
    return { primary: "#3b82f6", soft: "rgba(59,130,246,0.16)" };
  }
  if (lower.includes("rose") || lower.includes("red") || lower.includes("pink")) {
    return { primary: "#f43f5e", soft: "rgba(244,63,94,0.16)" };
  }
  if (lower.includes("amber") || lower.includes("gold") || lower.includes("orange")) {
    return { primary: "#f59e0b", soft: "rgba(245,158,11,0.16)" };
  }
  if (lower.includes("purple") || lower.includes("violet")) {
    return { primary: "#8b5cf6", soft: "rgba(139,92,246,0.16)" };
  }
  return null;
}

/**
 * Extracts valid JSON from raw model text even if wrapped in markdown fences or prose.
 */
export function extractJsonFromModelText(rawText: string): unknown {
  const fenced = rawText.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) {
    return JSON.parse(fenced[1].trim());
  }

  const trimmed = rawText.trim();
  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1));
  }

  return JSON.parse(trimmed);
}

function buildTodoFiles(title: string): ProjectFile[] {
  return [
    {
      path: "index.html",
      language: "html",
      content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
</head>
<body>
  <main class="app">
    <header class="head">
      <div>
        <span class="badge">Workspace Productivity</span>
        <h1>${escapeHtml(title)}</h1>
      </div>
      <span id="counter" class="counter">0 open</span>
    </header>
    <form id="task-form" class="composer">
      <input id="task-input" type="text" required placeholder="Add a new task..." />
      <button type="submit">Add Task</button>
    </form>
    <div class="filters">
      <button type="button" class="tab active" data-filter="all">All</button>
      <button type="button" class="tab" data-filter="active">Active</button>
      <button type="button" class="tab" data-filter="done">Completed</button>
    </div>
    <ul id="task-list" class="list"></ul>
  </main>
</body>
</html>`,
    },
    {
      path: "styles.css",
      language: "css",
      content: `* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: system-ui, -apple-system, sans-serif; background: #09090b; color: #f4f4f5; min-height: 100vh; display: flex; justify-content: center; padding: 40px 16px; }
.app { width: 100%; max-width: 560px; background: #18181b; border: 1px solid #27272a; border-radius: 16px; padding: 28px; height: fit-content; }
.head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; margin-bottom: 20px; }
.badge { display: inline-block; font-size: 0.72rem; color: #a5b4fc; background: rgba(99,102,241,0.16); padding: 3px 10px; border-radius: 999px; margin-bottom: 8px; }
h1 { font-size: 1.5rem; letter-spacing: -0.02em; }
.counter { font-size: 0.8rem; color: #34d399; background: rgba(16,185,129,0.12); padding: 4px 10px; border-radius: 999px; }
.composer { display: flex; gap: 8px; margin-bottom: 16px; }
.composer input { flex: 1; background: #09090b; border: 1px solid #27272a; color: #f4f4f5; padding: 10px 12px; border-radius: 10px; }
.composer button { background: #6366f1; color: white; border: none; padding: 10px 16px; border-radius: 10px; font-weight: 600; cursor: pointer; }
.filters { display: flex; gap: 8px; margin-bottom: 16px; }
.tab { background: transparent; border: 1px solid #27272a; color: #a1a1aa; padding: 6px 12px; border-radius: 8px; font-size: 0.8rem; cursor: pointer; }
.tab.active { background: #6366f1; border-color: #6366f1; color: white; }
.list { list-style: none; display: flex; flex-direction: column; gap: 8px; }
.item { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 12px; border-radius: 10px; background: #09090b; border: 1px solid #27272a; }
.item label { display: flex; align-items: center; gap: 10px; flex: 1; cursor: pointer; font-size: 0.9rem; }
.item.done span { text-decoration: line-through; color: #71717a; }
.del { background: transparent; border: none; color: #71717a; cursor: pointer; font-size: 1.1rem; padding: 2px 6px; }
.del:hover { color: #f43f5e; }`,
    },
    {
      path: "app.js",
      language: "ts",
      content: `const items = [
  { id: 1, text: "Review product requirements", done: true },
  { id: 2, text: "Customize UI & deploy live", done: false },
];
let filter = "all";
const list = document.getElementById("task-list");
const counter = document.getElementById("counter");
const form = document.getElementById("task-form");
const input = document.getElementById("task-input");

function render() {
  if (!list || !counter) return;
  const visible = items.filter((t) => filter === "all" ? true : filter === "active" ? !t.done : t.done);
  list.innerHTML = "";
  visible.forEach((t) => {
    const li = document.createElement("li");
    li.className = "item" + (t.done ? " done" : "");
    li.innerHTML = "<label><input type='checkbox' " + (t.done ? "checked" : "") + "/><span></span></label><button class='del' type='button'>&times;</button>";
    li.querySelector("span").textContent = t.text;
    li.querySelector("input").addEventListener("change", () => { t.done = !t.done; render(); });
    li.querySelector(".del").addEventListener("click", () => {
      const idx = items.findIndex((x) => x.id === t.id);
      if (idx >= 0) items.splice(idx, 1);
      render();
    });
    list.appendChild(li);
  });
  const openCount = items.filter((t) => !t.done).length;
  counter.textContent = openCount + " open";
}

form?.addEventListener("submit", (e) => {
  e.preventDefault();
  const val = input?.value.trim();
  if (!val) return;
  items.unshift({ id: Date.now(), text: val, done: false });
  if (input) input.value = "";
  render();
});

document.querySelectorAll(".tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    filter = btn.getAttribute("data-filter") || "all";
    render();
  });
});

render();`,
    },
  ];
}

function buildCalculatorFiles(title: string): ProjectFile[] {
  return [
    {
      path: "index.html",
      language: "html",
      content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
</head>
<body>
  <main class="calc-shell">
    <div class="title">${escapeHtml(title)}</div>
    <div id="display" class="display">0</div>
    <div class="keys">
      <button data-act="clear" class="fn">AC</button>
      <button data-act="sign" class="fn">+/-</button>
      <button data-val="%" class="fn">%</button>
      <button data-val="/" class="op">&divide;</button>
      <button data-val="7">7</button><button data-val="8">8</button><button data-val="9">9</button>
      <button data-val="*" class="op">&times;</button>
      <button data-val="4">4</button><button data-val="5">5</button><button data-val="6">6</button>
      <button data-val="-" class="op">&minus;</button>
      <button data-val="1">1</button><button data-val="2">2</button><button data-val="3">3</button>
      <button data-val="+" class="op">+</button>
      <button data-val="0" class="zero">0</button><button data-val=".">.</button>
      <button data-act="eval" class="eq">=</button>
    </div>
  </main>
</body>
</html>`,
    },
    {
      path: "styles.css",
      language: "css",
      content: `* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: system-ui, sans-serif; background: #09090b; color: #fafafa; min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 20px; }
.calc-shell { width: 100%; max-width: 340px; background: #18181b; border: 1px solid #27272a; border-radius: 20px; padding: 20px; box-shadow: 0 24px 48px rgba(0,0,0,0.4); }
.title { font-size: 0.78rem; color: #a1a1aa; margin-bottom: 10px; }
.display { background: #09090b; border: 1px solid #27272a; border-radius: 12px; padding: 18px 16px; text-align: right; font-size: 2rem; font-weight: 700; font-family: monospace; margin-bottom: 16px; overflow-x: auto; }
.keys { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; }
button { height: 52px; border-radius: 12px; border: 1px solid #27272a; background: #27272a; color: #fafafa; font-size: 1.05rem; font-weight: 600; cursor: pointer; }
button:hover { filter: brightness(1.15); }
.fn { background: #3f3f46; color: #e4e4e7; }
.op, .eq { background: #6366f1; border-color: #6366f1; color: white; }
.zero { grid-column: span 2; }`,
    },
    {
      path: "app.js",
      language: "ts",
      content: `let expr = "";
const display = document.getElementById("display");
function update(val) { if (display) display.textContent = val || "0"; }

document.querySelectorAll("button").forEach((btn) => {
  btn.addEventListener("click", () => {
    const act = btn.getAttribute("data-act");
    const val = btn.getAttribute("data-val");
    if (act === "clear") { expr = ""; update("0"); return; }
    if (act === "sign") { expr = expr.startsWith("-") ? expr.slice(1) : "-" + expr; update(expr); return; }
    if (act === "eval") {
      try {
        if (!/^[0-9+\\-*/.%()\\s]+$/.test(expr)) throw new Error("invalid");
        const out = Function("return (" + expr + ")")();
        expr = String(Number.isFinite(out) ? Number(out.toFixed(6)) : "Error");
        update(expr);
      } catch { expr = ""; update("Error"); }
      return;
    }
    if (val) { expr += val; update(expr); }
  });
});`,
    },
  ];
}

function buildCustomLandingFiles(title: string): ProjectFile[] {
  return [
    {
      path: "index.html",
      language: "html",
      content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
</head>
<body>
  <div class="page">
    <nav class="nav">
      <strong class="brand">${escapeHtml(title)}</strong>
      <div class="nav-links">
        <a href="#features">Features</a>
        <a href="#about">About</a>
        <a href="#pricing">Pricing</a>
        <a href="#contact">Contact</a>
        <button id="nav-cta" class="btn-primary">Get Started</button>
      </div>
    </nav>
    <header class="hero">
      <span class="pill">Production Ready • Interactive Graphics &amp; Motion</span>
      <h1>${escapeHtml(title)}</h1>
      <p>Designed with responsive layouts, inline vector graphics, smooth animations, interactive pricing, and working navigation across every section.</p>
      <div class="actions">
        <button id="hero-cta" class="btn-primary">Launch Now</button>
        <button id="billing-toggle" class="btn-secondary">Monthly Plan</button>
      </div>
      <div class="hero-graphic" aria-hidden="true">
        <svg viewBox="0 0 560 150" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect x="4" y="6" width="552" height="138" rx="16" fill="#18181b" stroke="#27272a" stroke-width="1.5"/>
          <rect x="26" y="28" width="130" height="14" rx="7" fill="#6366f1" fill-opacity="0.3"/>
          <rect x="26" y="54" width="190" height="10" rx="5" fill="#27272a"/>
          <rect x="26" y="74" width="160" height="10" rx="5" fill="#27272a"/>
          <rect x="26" y="98" width="94" height="26" rx="8" fill="#6366f1"/>
          <path d="M270 112 L320 74 L368 92 L430 42 L488 64 L528 32" stroke="#34d399" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
          <circle cx="430" cy="42" r="6" fill="#34d399"/>
          <circle cx="528" cy="32" r="6" fill="#6366f1"/>
        </svg>
      </div>
    </header>
    <section id="features" class="grid">
      <article class="card"><h3>Fast Onboarding</h3><p>Launch in minutes with structured components and clean typography.</p></article>
      <article class="card"><h3>Built-in Analytics</h3><p>Track user conversion and workspace growth in real time.</p></article>
      <article class="card"><h3>Enterprise Security</h3><p>Strict data isolation, encrypted transport, and audit logging.</p></article>
    </section>
    <section id="about" class="card" style="margin-bottom:24px;">
      <h3>About ${escapeHtml(title)}</h3>
      <p>Every navigation item, interactive control, and form in this workspace runs smoothly without leaving the page.</p>
    </section>
    <section id="pricing" class="pricing" style="margin-bottom:24px;">
      <div class="card"><h3>Starter</h3><p class="price" data-m="$19" data-y="$15">$19<span>/mo</span></p><p>Everything needed to ship your first release.</p></div>
      <div class="card featured"><h3>Pro Scale</h3><p class="price" data-m="$49" data-y="$39">$49<span>/mo</span></p><p>Unlimited collaborators, priority speed, and exports.</p></div>
    </section>
    <section id="contact" class="card">
      <h3>Contact Us</h3>
      <form id="contact-form" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;">
        <input type="text" required placeholder="Your name" style="flex:1;min-width:140px;padding:8px 12px;border-radius:8px;border:1px solid #27272a;background:#09090b;color:inherit;" />
        <input type="email" required placeholder="you@example.com" style="flex:1;min-width:160px;padding:8px 12px;border-radius:8px;border:1px solid #27272a;background:#09090b;color:inherit;" />
        <button type="submit" class="btn-primary">Send Message</button>
      </form>
    </section>
    <p id="status" class="status" aria-live="polite"></p>
  </div>
</body>
</html>`,
    },
    {
      path: "styles.css",
      language: "css",
      content: `* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: system-ui, -apple-system, sans-serif; background: #09090b; color: #fafafa; line-height: 1.6; }
.page { max-width: 980px; margin: 0 auto; padding: 24px; }
@keyframes fadeUp { from { opacity: 0; transform: translateY(12px); } to { opacity: 1; transform: translateY(0); } }
.nav { display: flex; justify-content: space-between; align-items: center; padding-bottom: 40px; gap: 16px; flex-wrap: wrap; }
.brand { font-size: 1.05rem; letter-spacing: -0.02em; }
.nav-links { display: flex; align-items: center; gap: 18px; }
.nav-links a { color: #a1a1aa; text-decoration: none; font-size: 0.9rem; }
.hero { text-align: center; padding: 32px 0 44px; animation: fadeUp 0.5s ease both; }
.hero-graphic { max-width: 560px; margin: 26px auto 0; }
.hero-graphic svg { width: 100%; height: auto; display: block; }
.card { background: #18181b; border: 1px solid #27272a; border-radius: 12px; padding: 22px; transition: transform 0.2s ease, border-color 0.2s ease; }
.card:hover { transform: translateY(-3px); border-color: #6366f1; }
.pill { display: inline-block; padding: 4px 12px; border-radius: 999px; font-size: 0.78rem; background: rgba(99,102,241,0.16); color: #a5b4fc; border: 1px solid rgba(99,102,241,0.35); margin-bottom: 16px; }
.hero h1 { font-size: clamp(2rem, 4vw, 3rem); letter-spacing: -0.03em; margin-bottom: 12px; }
.hero p { color: #a1a1aa; max-width: 580px; margin: 0 auto 24px; }
.actions { display: flex; gap: 12px; justify-content: center; flex-wrap: wrap; }
.btn-primary { background: #6366f1; color: #ffffff; border: none; padding: 10px 18px; border-radius: 8px; font-weight: 600; cursor: pointer; }
.btn-secondary { background: #18181b; color: #f4f4f5; border: 1px solid #27272a; padding: 10px 18px; border-radius: 8px; cursor: pointer; }
.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 16px; margin-bottom: 24px; }
.pricing { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 16px; }
.card.featured { border-color: #6366f1; }
.card h3 { margin-bottom: 8px; font-size: 1.05rem; }
.card p { color: #a1a1aa; font-size: 0.9rem; }
.price { font-size: 2rem; font-weight: 700; color: #fafafa !important; margin: 8px 0; }
.price span { font-size: 0.9rem; color: #a1a1aa; font-weight: 400; }
.status { text-align: center; margin-top: 20px; color: #a5b4fc; font-size: 0.9rem; min-height: 24px; }`,
    },
    {
      path: "app.js",
      language: "ts",
      content: `let yearly = false;
const toggle = document.getElementById("billing-toggle");
const status = document.getElementById("status");

toggle?.addEventListener("click", () => {
  yearly = !yearly;
  toggle.textContent = yearly ? "Yearly Plan (-20%)" : "Monthly Plan";
  document.querySelectorAll(".price").forEach((el) => {
    const v = yearly ? el.getAttribute("data-y") : el.getAttribute("data-m");
    if (v) el.innerHTML = v + "<span>/mo</span>";
  });
});

document.querySelectorAll("#nav-cta, #hero-cta").forEach((btn) => {
  btn.addEventListener("click", () => {
    const contactEl = document.getElementById("contact");
    if (contactEl) contactEl.scrollIntoView({ behavior: "smooth" });
    if (status) status.textContent = "Interactive preview ready — fill out the form below.";
  });
});

document.getElementById("contact-form")?.addEventListener("submit", (e) => {
  e.preventDefault();
  if (status) status.textContent = "Message received! Thanks for reaching out.";
  e.target.reset();
});`,
    },
  ];
}

function buildExpenseTrackerFiles(title: string): ProjectFile[] {
  return [
    {
      path: "index.html",
      language: "html",
      content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
</head>
<body>
  <main class="shell">
    <header class="topbar">
      <div>
        <span class="tag">Finance Workspace</span>
        <h1>${escapeHtml(title)}</h1>
      </div>
      <div class="stat-box">
        <span class="stat-label">Total Spent</span>
        <strong id="total-amount">$0.00</strong>
      </div>
    </header>
    <form id="expense-form" class="entry-form">
      <input id="exp-title" type="text" required placeholder="Expense description (e.g. Coffee)" />
      <input id="exp-amount" type="number" min="0.01" step="0.01" required placeholder="Amount ($)" />
      <select id="exp-cat" aria-label="Category">
        <option value="Food">Food</option>
        <option value="Transport">Transport</option>
        <option value="Utilities">Utilities</option>
        <option value="Other">Other</option>
      </select>
      <button type="submit">Add Expense</button>
    </form>
    <div class="filters">
      <button type="button" class="chip active" data-cat="All">All</button>
      <button type="button" class="chip" data-cat="Food">Food</button>
      <button type="button" class="chip" data-cat="Transport">Transport</button>
      <button type="button" class="chip" data-cat="Utilities">Utilities</button>
    </div>
    <ul id="expense-list" class="exp-list"></ul>
  </main>
</body>
</html>`,
    },
    {
      path: "styles.css",
      language: "css",
      content: `* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: system-ui, -apple-system, sans-serif; background: #09090b; color: #f4f4f5; padding: 32px 16px; min-height: 100vh; }
.shell { max-width: 680px; margin: 0 auto; background: #18181b; border: 1px solid #27272a; border-radius: 16px; padding: 24px; }
.topbar { display: flex; justify-content: space-between; align-items: center; gap: 16px; margin-bottom: 20px; flex-wrap: wrap; }
.tag { font-size: 0.72rem; color: #34d399; background: rgba(16,185,129,0.14); padding: 3px 10px; border-radius: 999px; display: inline-block; margin-bottom: 6px; }
h1 { font-size: 1.35rem; }
.stat-box { background: #09090b; border: 1px solid #27272a; padding: 10px 16px; border-radius: 12px; text-align: right; }
.stat-label { display: block; font-size: 0.72rem; color: #a1a1aa; }
#total-amount { font-size: 1.25rem; color: #34d399; }
.entry-form { display: grid; grid-template-columns: 2fr 1fr 1fr auto; gap: 8px; margin-bottom: 16px; }
.entry-form input, .entry-form select { background: #09090b; border: 1px solid #27272a; color: #f4f4f5; padding: 9px 10px; border-radius: 8px; }
.entry-form button { background: #2563eb; color: #fff; border: none; padding: 9px 14px; border-radius: 8px; font-weight: 600; cursor: pointer; }
.filters { display: flex; gap: 8px; margin-bottom: 14px; flex-wrap: wrap; }
.chip { background: transparent; border: 1px solid #27272a; color: #a1a1aa; padding: 5px 12px; border-radius: 999px; font-size: 0.8rem; cursor: pointer; }
.chip.active { background: #2563eb; border-color: #2563eb; color: #fff; }
.exp-list { list-style: none; display: flex; flex-direction: column; gap: 8px; }
.exp-row { display: flex; justify-content: space-between; align-items: center; padding: 11px 14px; background: #09090b; border: 1px solid #27272a; border-radius: 10px; font-size: 0.9rem; }
.exp-meta { display: flex; align-items: center; gap: 10px; }
.cat-pill { font-size: 0.72rem; background: #27272a; color: #d4d4d8; padding: 2px 8px; border-radius: 999px; }
.del-btn { background: transparent; border: none; color: #71717a; cursor: pointer; margin-left: 10px; font-size: 1rem; }
@media (max-width: 600px) { .entry-form { grid-template-columns: 1fr; } }`,
    },
    {
      path: "app.js",
      language: "ts",
      content: `const expenses = [
  { id: 1, title: "Cloud Hosting", amount: 24.0, category: "Utilities" },
  { id: 2, title: "Team Espresso", amount: 12.5, category: "Food" },
];
let activeCat = "All";
const listEl = document.getElementById("expense-list");
const totalEl = document.getElementById("total-amount");
const form = document.getElementById("expense-form");

function render() {
  const filtered = activeCat === "All" ? expenses : expenses.filter((e) => e.category === activeCat);
  const sum = filtered.reduce((acc, e) => acc + e.amount, 0);
  if (totalEl) totalEl.textContent = "$" + sum.toFixed(2);
  if (!listEl) return;
  listEl.innerHTML = "";
  filtered.forEach((item) => {
    const li = document.createElement("li");
    li.className = "exp-row";
    li.innerHTML = "<span>" + item.title + "</span>";
    const meta = document.createElement("div");
    meta.className = "exp-meta";
    meta.innerHTML = '<span class="cat-pill">' + item.category + "</span><strong>$" + item.amount.toFixed(2) + "</strong>";
    const del = document.createElement("button");
    del.className = "del-btn";
    del.textContent = "×";
    del.addEventListener("click", () => {
      const idx = expenses.findIndex((x) => x.id === item.id);
      if (idx !== -1) expenses.splice(idx, 1);
      render();
    });
    meta.appendChild(del);
    li.appendChild(meta);
    listEl.appendChild(li);
  });
}

form?.addEventListener("submit", (e) => {
  e.preventDefault();
  const t = document.getElementById("exp-title").value.trim();
  const a = Number.parseFloat(document.getElementById("exp-amount").value);
  const c = document.getElementById("exp-cat").value;
  if (!t || !Number.isFinite(a) || a <= 0) return;
  expenses.unshift({ id: Date.now(), title: t, amount: a, category: c });
  form.reset();
  render();
});

document.querySelectorAll(".chip").forEach((btn) => {
  btn.addEventListener("click", () => {
    activeCat = btn.getAttribute("data-cat") || "All";
    document.querySelectorAll(".chip").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    render();
  });
});
render();`,
    },
  ];
}

function buildKanbanBoardFiles(title: string): ProjectFile[] {
  return [
    {
      path: "index.html",
      language: "html",
      content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
</head>
<body>
  <main class="board-wrap">
    <header class="board-head">
      <div>
        <span class="badge">Kanban Board</span>
        <h1>${escapeHtml(title)}</h1>
      </div>
      <input id="card-search" type="search" placeholder="Filter cards..." />
    </header>
    <div id="columns" class="columns"></div>
  </main>
</body>
</html>`,
    },
    {
      path: "styles.css",
      language: "css",
      content: `* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: system-ui, -apple-system, sans-serif; background: #09090b; color: #f4f4f5; padding: 24px; min-height: 100vh; }
.board-wrap { max-width: 1080px; margin: 0 auto; }
.board-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 20px; flex-wrap: wrap; }
.badge { font-size: 0.72rem; color: #93c5fd; background: rgba(59,130,246,0.16); padding: 3px 10px; border-radius: 999px; display: inline-block; margin-bottom: 6px; }
h1 { font-size: 1.35rem; }
#card-search { background: #18181b; border: 1px solid #27272a; color: #f4f4f5; padding: 8px 12px; border-radius: 8px; min-width: 220px; }
.columns { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 16px; align-items: start; }
.col { background: #18181b; border: 1px solid #27272a; border-radius: 14px; padding: 14px; }
.col-head { display: flex; justify-content: space-between; font-size: 0.85rem; font-weight: 600; margin-bottom: 12px; }
.col-count { color: #a1a1aa; font-family: monospace; }
.cards { display: flex; flex-direction: column; gap: 8px; margin-bottom: 12px; }
.k-card { background: #09090b; border: 1px solid #27272a; border-radius: 10px; padding: 10px; font-size: 0.85rem; }
.k-actions { display: flex; gap: 6px; margin-top: 8px; }
.k-btn { font-size: 0.72rem; background: #27272a; color: #e4e4e7; border: none; padding: 3px 8px; border-radius: 6px; cursor: pointer; }
.add-form { display: flex; gap: 6px; }
.add-form input { flex: 1; background: #09090b; border: 1px solid #27272a; color: #f4f4f5; padding: 7px 9px; border-radius: 8px; font-size: 0.8rem; }
.add-form button { background: #2563eb; color: #fff; border: none; padding: 7px 10px; border-radius: 8px; font-size: 0.78rem; font-weight: 600; cursor: pointer; }`,
    },
    {
      path: "app.js",
      language: "ts",
      content: `const cols = [
  { id: "todo", name: "To Do", items: ["Plan sprint tasks", "Design system review"] },
  { id: "doing", name: "In Progress", items: ["Build interactive UI"] },
  { id: "done", name: "Done", items: ["Setup repository"] },
];
let q = "";
const wrap = document.getElementById("columns");
const searchEl = document.getElementById("card-search");

function render() {
  if (!wrap) return;
  wrap.innerHTML = "";
  cols.forEach((col, ci) => {
    const visible = col.items.filter((txt) => txt.toLowerCase().includes(q));
    const el = document.createElement("section");
    el.className = "col";
    el.innerHTML = '<div class="col-head"><span>' + col.name + '</span><span class="col-count">' + visible.length + "</span></div>";
    const list = document.createElement("div");
    list.className = "cards";
    visible.forEach((txt) => {
      const card = document.createElement("div");
      card.className = "k-card";
      const p = document.createElement("p");
      p.textContent = txt;
      card.appendChild(p);
      const act = document.createElement("div");
      act.className = "k-actions";
      if (ci > 0) {
        const b = document.createElement("button");
        b.className = "k-btn";
        b.textContent = "←";
        b.onclick = () => {
          const idx = col.items.indexOf(txt);
          if (idx > -1) { col.items.splice(idx, 1); cols[ci - 1].items.push(txt); render(); }
        };
        act.appendChild(b);
      }
      if (ci < cols.length - 1) {
        const f = document.createElement("button");
        f.className = "k-btn";
        f.textContent = "→";
        f.onclick = () => {
          const idx = col.items.indexOf(txt);
          if (idx > -1) { col.items.splice(idx, 1); cols[ci + 1].items.push(txt); render(); }
        };
        act.appendChild(f);
      }
      card.appendChild(act);
      list.appendChild(card);
    });
    el.appendChild(list);
    const form = document.createElement("form");
    form.className = "add-form";
    form.innerHTML = '<input type="text" required placeholder="+ Add card..." /><button type="submit">Add</button>';
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const inp = form.querySelector("input");
      if (inp && inp.value.trim()) {
        col.items.push(inp.value.trim());
        render();
      }
    });
    el.appendChild(form);
    wrap.appendChild(el);
  });
}

searchEl?.addEventListener("input", () => {
  q = searchEl.value.trim().toLowerCase();
  render();
});
render();`,
    },
  ];
}

/**
 * Deterministic local app-modification engine used when GEMINI_API_KEY is unset
 * or when all cloud models are temporarily experiencing capacity spikes.
 */
function runLocalBuilderEngine(
  prompt: string,
  currentFiles: readonly ProjectFile[],
  fallbackReason?: string,
): GenerationResult {
  const lower = prompt.toLowerCase();
  const accent = detectAccentColor(prompt);
  const wantsLightTheme = lower.includes("light theme") || lower.includes("light mode");
  const wantsFaq = lower.includes("faq");
  const wantsTestimonials = lower.includes("testimonial") || lower.includes("reviews");
  const wantsWaitlist = lower.includes("waitlist") || lower.includes("email signup");

  const isBlankStarter =
    currentFiles.length === 0 ||
    currentFiles.some((f) =>
      f.content.includes("Use the AI prompt box to customize this app"),
    );
  const wantsFoodStore =
    /\b(foodpanda|ubereats|doordash|deliveroo|zomato|swiggy|restaurant|food delivery)\b/.test(lower);
  const wantsEcommerce =
    !wantsFoodStore &&
    /\b(shopify|amazon|storefront|ecommerce|e-commerce|catalog|shop)\b/.test(lower);
  const wantsMediaPlayer =
    /\b(spotify|music player|soundcloud|playlist|audio player|podcast)\b/.test(lower);
  const wantsDashboard =
    /\b(stripe|analytics|crm|revenue|invoice|metrics dashboard)\b/.test(lower);
  const wantsKanban = lower.includes("trello") || lower.includes("kanban");
  const wantsExpense =
    lower.includes("expense") ||
    lower.includes("budget") ||
    lower.includes("spending") ||
    lower.includes("finance");
  const wantsTodo =
    lower.includes("todo") || lower.includes("task") || lower.includes("checklist");
  const wantsCalc = lower.includes("calculator") || lower.includes("calc");
  const isStyleOrSectionEditOnly =
    wantsFaq || wantsTestimonials || wantsWaitlist || Boolean(accent) || wantsLightTheme;
  const wantsFullAppBuild =
    isBlankStarter ||
    (/\b(build|create|make|generate|clone)\b/i.test(prompt) && !isStyleOrSectionEditOnly);

  const title = deriveTitleFromPrompt(prompt);

  if (wantsFoodStore && !isStyleOrSectionEditOnly) {
    return {
      files: buildStorefrontCloneFiles(title, true),
      summary: `${fallbackReason ? `${fallbackReason} — ` : ""}Built interactive food delivery storefront with SVG art, live cart & motion`,
      modelName: "local-builder-v2",
      mode: "local_engine",
      inputTokens: Math.ceil(prompt.length / 4),
      outputTokens: 640,
      creditsCharged: 5,
    };
  }

  if (wantsEcommerce && !isStyleOrSectionEditOnly) {
    return {
      files: buildStorefrontCloneFiles(title, false),
      summary: `${fallbackReason ? `${fallbackReason} — ` : ""}Built interactive e-commerce storefront with vector graphics, search & cart`,
      modelName: "local-builder-v2",
      mode: "local_engine",
      inputTokens: Math.ceil(prompt.length / 4),
      outputTokens: 640,
      creditsCharged: 5,
    };
  }

  if (wantsMediaPlayer && !isStyleOrSectionEditOnly) {
    return {
      files: buildMediaPlayerCloneFiles(title),
      summary: `${fallbackReason ? `${fallbackReason} — ` : ""}Built interactive media player with SVG covers, live equalizer motion & Web Audio`,
      modelName: "local-builder-v2",
      mode: "local_engine",
      inputTokens: Math.ceil(prompt.length / 4),
      outputTokens: 640,
      creditsCharged: 5,
    };
  }

  if (wantsDashboard && !isStyleOrSectionEditOnly) {
    return {
      files: buildAnalyticsDashboardCloneFiles(title),
      summary: `${fallbackReason ? `${fallbackReason} — ` : ""}Built interactive analytics CRM with animated SVG charts & invoices`,
      modelName: "local-builder-v2",
      mode: "local_engine",
      inputTokens: Math.ceil(prompt.length / 4),
      outputTokens: 640,
      creditsCharged: 5,
    };
  }

  if (wantsKanban) {
    return {
      files: buildKanbanBoardFiles(title),
      summary: `${fallbackReason ? `${fallbackReason} — ` : ""}Built interactive Kanban board`,
      modelName: "local-builder-v1",
      mode: "local_engine",
      inputTokens: Math.ceil(prompt.length / 4),
      outputTokens: 340,
      creditsCharged: 5,
    };
  }

  if (wantsExpense) {
    return {
      files: buildExpenseTrackerFiles(title),
      summary: `${fallbackReason ? `${fallbackReason} — ` : ""}Built interactive ${title}`,
      modelName: "local-builder-v1",
      mode: "local_engine",
      inputTokens: Math.ceil(prompt.length / 4),
      outputTokens: 340,
      creditsCharged: 5,
    };
  }

  if (wantsTodo) {
    return {
      files: buildTodoFiles(title),
      summary: `${fallbackReason ? `${fallbackReason} — ` : ""}Built interactive ${title}`,
      modelName: "local-builder-v1",
      mode: "local_engine",
      inputTokens: Math.ceil(prompt.length / 4),
      outputTokens: 320,
      creditsCharged: 5,
    };
  }

  if (wantsCalc) {
    return {
      files: buildCalculatorFiles(title),
      summary: `${fallbackReason ? `${fallbackReason} — ` : ""}Built interactive ${title}`,
      modelName: "local-builder-v1",
      mode: "local_engine",
      inputTokens: Math.ceil(prompt.length / 4),
      outputTokens: 280,
      creditsCharged: 5,
    };
  }

  let workingFiles = wantsFullAppBuild ? buildCustomLandingFiles(title) : currentFiles.map((f) => ({ ...f }));
  const changes: string[] = wantsFullAppBuild ? [`built ${title}`] : [];

  workingFiles = workingFiles.map((file) => {
    if (file.path === "styles.css") {
      let css = file.content;
      if (accent) {
        css = css
          .replace(/#6366f1/g, accent.primary)
          .replace(/#34d399/g, accent.primary)
          .replace(/rgba\(99,102,241,0\.16\)/g, accent.soft);
        changes.push("updated accent palette");
      }
      if (wantsLightTheme) {
        css = css
          .replace(/background:\s*#09090b/g, "background: #f8fafc")
          .replace(/background:\s*#0f172a/g, "background: #f8fafc")
          .replace(/color:\s*#fafafa/g, "color: #0f172a")
          .replace(/color:\s*#f8fafc/g, "color: #0f172a")
          .replace(/color:\s*#e4e4e7/g, "color: #0f172a")
          .replace(/background:\s*#18181b/g, "background: #ffffff")
          .replace(/background:\s*#1e293b/g, "background: #ffffff")
          .replace(/border:\s*1px solid #27272a/g, "border: 1px solid #e2e8f0")
          .replace(/border:\s*1px solid #334155/g, "border: 1px solid #e2e8f0")
          .replace(/color:\s*#a1a1aa/g, "color: #475569")
          .replace(/color:\s*#94a3b8/g, "color: #475569");
        changes.push("switched to light theme");
      }
      return { ...file, content: css };
    }

    if (file.path === "index.html") {
      let html = file.content;
      const injectedSections: string[] = [];

      if (wantsFaq && !html.includes('data-uab-section="faq"')) {
        injectedSections.push(
          `<section data-uab-section="faq" style="margin-top:28px;padding:20px;border:1px solid #27272a;border-radius:12px;">
  <h2 style="font-size:1.15rem;margin-bottom:10px;">Frequently Asked Questions</h2>
  <p style="color:#a1a1aa;font-size:0.9rem;margin-bottom:8px;"><strong>How fast can we launch?</strong> Clone a template, customize with AI, and export clean code in minutes.</p>
  <p style="color:#a1a1aa;font-size:0.9rem;"><strong>Do I own the code?</strong> Yes—download a full ZIP or push directly to GitHub anytime.</p>
</section>`,
        );
        changes.push("added FAQ section");
      }

      if (wantsTestimonials && !html.includes('data-uab-section="testimonials"')) {
        injectedSections.push(
          `<section data-uab-section="testimonials" style="margin-top:28px;display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px;">
  <blockquote style="padding:18px;border:1px solid #27272a;border-radius:12px;font-size:0.9rem;">“Cut our MVP launch from 6 weeks to 2 days.” <footer style="margin-top:8px;color:#a1a1aa;">— Maya R., Founder</footer></blockquote>
  <blockquote style="padding:18px;border:1px solid #27272a;border-radius:12px;font-size:0.9rem;">“The version snapshots saved us so many times.” <footer style="margin-top:8px;color:#a1a1aa;">— Alex T., Product Lead</footer></blockquote>
</section>`,
        );
        changes.push("added testimonials");
      }

      if (wantsWaitlist && !html.includes('data-uab-section="waitlist"')) {
        injectedSections.push(
          `<section data-uab-section="waitlist" style="margin-top:28px;padding:20px;border:1px solid #27272a;border-radius:12px;text-align:center;">
  <h2 style="font-size:1.15rem;margin-bottom:8px;">Join the Early Access Waitlist</h2>
  <form onsubmit="event.preventDefault(); this.querySelector('span').textContent='Added to waitlist preview!';" style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:10px;">
    <input type="email" required placeholder="you@company.com" style="padding:8px 12px;border-radius:8px;border:1px solid #3f3f46;background:#18181b;color:inherit;" />
    <button type="submit" style="padding:8px 16px;border-radius:8px;border:none;background:#6366f1;color:white;font-weight:600;cursor:pointer;">Request Access</button>
    <span style="width:100%;font-size:0.8rem;color:#a5b4fc;"></span>
  </form>
</section>`,
        );
        changes.push("added waitlist form");
      }

      if (injectedSections.length > 0 && html.includes("</body>")) {
        html = html.replace("</body>", `${injectedSections.join("\n")}\n</body>`);
      }

      return { ...file, content: html };
    }

    return { ...file };
  });

  const baseSummary =
    changes.length > 0
      ? `Local engine: ${changes.join(", ")}`
      : `Updated ${title}`;

  return {
    files: workingFiles,
    summary: fallbackReason ? `${fallbackReason} — ${baseSummary}` : baseSummary,
    modelName: "local-builder-v1",
    mode: "local_engine",
    inputTokens: Math.ceil(prompt.length / 4),
    outputTokens: 180,
    creditsCharged: 5,
  };
}

async function requestGoogleModel(
  modelName: string,
  apiKey: string,
  systemInstruction: string,
  prompt: string,
  currentFiles: readonly ProjectFile[],
  remainingBudgetMs = TOTAL_GENERATION_BUDGET_MS,
): Promise<GenerationResult> {
  const controller = new AbortController();
  const timeoutMs = getModelTimeoutMs(modelName, remainingBudgetMs);
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const isGemma = modelName.startsWith("gemma-");

  const isBlankStarter =
    currentFiles.length === 0 ||
    currentFiles.some((f) =>
      f.content.includes("Use the AI prompt box to customize this app"),
    );

  const contextSection = isBlankStarter
    ? "Starting from a blank project — create index.html, styles.css, and app.js from scratch."
    : `Current files:\n${currentFiles
        .map((f) => `===FILE:${f.path}===\n${f.content}`)
        .join("\n")}`;

  const userPayload = `User request: ${prompt}\n\n${contextSection}`;
  const combinedPrompt = `${systemInstruction}\n\n${userPayload}`;

  const requestBody = isGemma
    ? {
        contents: [{ role: "user", parts: [{ text: combinedPrompt }] }],
        generationConfig: { temperature: 0.3, maxOutputTokens: 8192 },
      }
    : {
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents: [{ role: "user", parts: [{ text: userPayload }] }],
        generationConfig: { temperature: 0.3, maxOutputTokens: 8192 },
      };

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        signal: controller.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestBody),
      },
    );

    if (!response.ok) {
      let detail = "";
      try {
        const errJson = (await response.json()) as { error?: { message?: string } };
        if (errJson.error?.message) detail = `: ${errJson.error.message}`;
      } catch {
        // Ignore non-JSON error body
      }
      const err = new Error(
        `Model ${modelName} returned ${response.status}${detail}`,
      ) as Error & { retryable?: boolean; statusCode?: number };
      err.retryable = RETRYABLE_STATUS_CODES.has(response.status);
      err.statusCode = response.status;
      throw err;
    }

    const payload = (await response.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
    };

    const rawText = payload.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      const err = new Error(`Model ${modelName} returned an empty response.`) as Error & {
        retryable?: boolean;
      };
      err.retryable = true;
      throw err;
    }

    let parsed: z.infer<typeof GeminiResponseSchema>;
    try {
      parsed = parseGeneratedOutput(rawText);
    } catch (parseErr) {
      const err = new Error(
        `Model ${modelName} returned invalid output structure: ${parseErr instanceof Error ? parseErr.message : "parse error"}`,
      ) as Error & { retryable?: boolean };
      err.retryable = true;
      throw err;
    }

    return {
      files: parsed.files,
      summary: parsed.summary,
      modelName,
      mode: "gemini",
      inputTokens: payload.usageMetadata?.promptTokenCount ?? 0,
      outputTokens: payload.usageMetadata?.candidatesTokenCount ?? 0,
      creditsCharged: 10,
    };
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      const timeoutErr = new Error(`Model ${modelName} timed out.`) as Error & {
        retryable?: boolean;
      };
      timeoutErr.retryable = true;
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Generates updated project files from a natural language prompt.
 * Prioritizes fast Google AI models with multi-model fallback, and gracefully falls
 * back to the local builder engine if all cloud models are temporarily unavailable.
 */
export async function generateProjectFiles(
  prompt: string,
  currentFiles: readonly ProjectFile[],
): Promise<GenerationResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return runLocalBuilderEngine(prompt, currentFiles);
  }

  const systemInstruction =
    "You are an elite frontend product & motion engineer inside Universal App Builder. " +
    "Build a complete, high-fidelity, responsive, 100% interactive web clone or application matching the user's request — including UI layout, real working functionality, CSS motion/animations, rich vector graphics/charts/icons, and images/illustrations.\n" +
    "CRITICAL FIDELITY, MOTION, GRAPHICS & WORKING LOGIC RULES:\n" +
    "- Write ALL styling in self-contained semantic CSS inside styles.css (NEVER emit Tailwind utility classes or external CDNs like cdn.tailwindcss.com, fonts.googleapis.com, or font-awesome). Use crisp system fonts (`system-ui, -apple-system, sans-serif`).\n" +
    "- GRAPHICS & IMAGES: Whenever public image URLs are provided in the prompt, render them in <img> elements with crisp aspect ratios; ALWAYS pair or supplement visual cards, heroes, avatars, logos, charts, and album/product art with rich custom multi-layer inline <svg> vector illustrations and crisp inline <svg> UI icons so nothing ever looks like bare text boxes.\n" +
    "- MOTION & ANIMATION: Include smooth CSS @keyframes (staggered card reveals, floating/pulse indicators, animated equalizer/progress/chart bars, drawer slide-ins, hover elevation transitions) and interactive JS state animations.\n" +
    "- REAL WORKING FUNCTIONALITY: Wire ALL navigation tabs/views (data-view or #section-id — NEVER dead href=\"/about\" or external links), search & category filters, add/edit/delete CRUD, modals/drawers, shopping cart/checkout math (for commerce/delivery), Web Audio synth tones + scrubber (for media players), live SVG charts (for dashboards), and localStorage persistence.\n" +
    "- Aim for rich completeness (roughly 120-230 lines each for index.html, styles.css, and app.js) so the full clone completes cleanly inside 8192 output tokens ending with `===END===`.\n" +
    "- NEVER use window.prompt(), alert(), or confirm() — always use inline forms or HTML modals/drawers, and pre-populate realistic sample items on initial load.\n" +
    "Reply ONLY using this exact delimiter format (no markdown code fences around the output):\n" +
    "===SUMMARY===\nOne short sentence describing what was built\n" +
    "===FILE:index.html===\nComplete valid HTML5 document\n" +
    "===FILE:styles.css===\nComplete modern responsive CSS with @keyframes motion\n" +
    "===FILE:app.js===\nComplete interactive vanilla JS\n" +
    "===END===\n" +
    "Keep paths relative without '..' and ensure all JS parses with zero syntax errors.";

  const primary = getActiveGeminiModel();
  const now = Date.now();
  const rawCandidates = [
    primary,
    ...GEMINI_FALLBACK_MODELS.filter((model) => model !== primary),
  ];
  const candidates =
    process.env.NODE_ENV === "test"
      ? rawCandidates
      : rawCandidates.filter((m) => (MODEL_COOLDOWN_UNTIL.get(m) ?? 0) <= now);
  const modelsToTry = candidates.length > 0 ? candidates : rawCandidates;

  const startedAt = Date.now();
  let lastError: unknown;
  for (const modelName of modelsToTry) {
    const elapsed = Date.now() - startedAt;
    const remainingBudgetMs = TOTAL_GENERATION_BUDGET_MS - elapsed;
    if (remainingBudgetMs < 3_500) {
      break;
    }

    try {
      return await requestGoogleModel(
        modelName,
        apiKey,
        systemInstruction,
        prompt,
        currentFiles,
        remainingBudgetMs,
      );
    } catch (err) {
      lastError = err;
      const statusCode =
        typeof err === "object" && err !== null && "statusCode" in err
          ? (err as { statusCode?: number }).statusCode
          : undefined;
      if (statusCode === 401 || statusCode === 403) {
        throw err;
      }
      const retryable =
        typeof err === "object" &&
        err !== null &&
        "retryable" in err &&
        (err as { retryable?: boolean }).retryable === true;
      if (!retryable) {
        throw err;
      }
      if (process.env.NODE_ENV !== "test") {
        MODEL_COOLDOWN_UNTIL.set(modelName, Date.now() + 60_000);
      }
    }
  }

  console.warn("All Google AI models unavailable, using local fallback:", lastError);
  return runLocalBuilderEngine(prompt, currentFiles, "[Cloud AI busy — Local Fallback]");
}

/**
 * Builds a structured AI synthesis prompt from an extracted public webpage blueprint
 * so the model replicates both the visual interface and working client-side behavior.
 */
export function buildWebsiteClonePrompt(
  bp: ExtractedPageBlueprint,
  customInstruction?: string,
): string {
  const sectionText = bp.sections
    .slice(0, 6)
    .map(
      (s, i) =>
        `${i + 1}. ${s.heading}${s.paragraphs.length ? ` — ${s.paragraphs.join(" ")}` : ""}${
          s.items.length ? ` [Items: ${s.items.join(", ")}]` : ""
        }`,
    )
    .join("\n");

  const formText = bp.forms
    .map((f) => `Inputs: [${f.inputs.join(", ")}], Submit: "${f.submitLabel}"`)
    .join("; ");

  const imageList = bp.images
    .slice(0, 6)
    .map((img) => `${img.role}: ${img.url} (alt="${img.alt}")`)
    .join("\n");

  const svgList = bp.inlineSvgs.slice(0, 3).join("\n");

  return [
    `Clone the complete visual design, layout architecture, brand graphics, images, CSS motion/animations, and interactive working functionality of ${bp.sourceUrl} into a standalone high-fidelity web replica.`,
    `Title: ${bp.title}`,
    `Description: ${bp.description}`,
    `Theme Palette: background=${bp.theme.backgroundColor}, surface=${bp.theme.surfaceColor}, text=${bp.theme.textColor}, accent=${bp.theme.accentColor}, darkMode=${bp.theme.isDark}`,
    `Design Tokens: font=${bp.designTokens.fontFamily}, radius=${bp.designTokens.borderRadius}, archetype=${bp.designTokens.layoutArchetype}, hasAnimations=${bp.designTokens.hasAnimations}`,
    `Interactive Widgets Detected: ${bp.widgets.join(", ") || "navigation, search, forms, modals"}`,
    bp.heroImage ? `Hero Image URL: ${bp.heroImage}` : "",
    bp.logoUrl ? `Brand Logo URL: ${bp.logoUrl}` : "",
    imageList ? `Extracted Image Assets:\n${imageList}` : "",
    svgList ? `Extracted Inline SVG Brand Graphics (reuse or refine cleanly):\n${svgList}` : "",
    bp.designTokens.keyframesSnippet
      ? `Original Keyframe Motion Cues:\n${bp.designTokens.keyframesSnippet}`
      : "",
    `Nav Links: ${bp.links.join(", ") || "Home, Features, Pricing, Contact"}`,
    `Primary Buttons: ${bp.buttons.join(", ") || "Get Started"}`,
    formText ? `Forms: ${formText}` : "",
    sectionText ? `Sections:\n${sectionText}` : "",
    bp.rawStructureSnippet
      ? `Source Content Snapshot:\n${bp.rawStructureSnippet.slice(0, 2200)}`
      : "",
    customInstruction?.trim()
      ? `User Customization Request: ${customInstruction.trim()}`
      : "",
    "Requirements: Replicate the target site's exact feel: (1) Keep or recreate its visual branding, hero media/<img> URLs + custom inline <svg> illustrations/icons, (2) Include smooth CSS @keyframes entrance motion, hover transitions, and animated drawers/modals, (3) Convert EVERY navigation link into working #section-id anchors or JS data-view tabs with full realistic content, and (4) Wire search/filters, forms, carts/players/charts, and interactive detail modals in app.js with zero broken links or secrets.",
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * Clones an extracted webpage blueprint using Cloud AI for high-fidelity UI & interactivity,
 * falling back seamlessly to deterministic blueprint reconstruction if Cloud AI is unavailable.
 */
export async function cloneWebsiteWithAi(
  bp: ExtractedPageBlueprint,
  customInstruction?: string,
): Promise<GenerationResult> {
  const isSyntheticShell = bp.sections.length === 0 && !bp.heroImage;
  const baselineFiles = isSyntheticShell
    ? runLocalBuilderEngine(`${bp.title} ${bp.sourceUrl}`, []).files
    : buildClonedFilesFromBlueprint(bp);
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return {
      files: baselineFiles,
      summary: `Cloned interface, graphics & interactive layout from ${new URL(bp.sourceUrl).hostname}`,
      modelName: "cloner-blueprint-v3",
      mode: "local_engine",
      inputTokens: 0,
      outputTokens: 0,
      creditsCharged: 5,
    };
  }

  const clonePrompt = buildWebsiteClonePrompt(bp, customInstruction);
  try {
    const aiResult = await generateProjectFiles(clonePrompt, []);
    // Preserve authentic cloned output unless AI dropped to local generic template
    if (aiResult.mode === "gemini" && aiResult.files.length > 0) {
      return aiResult;
    }
  } catch {
    // Fall back deterministically to the rich blueprint/archetype clone below
  }

  return {
    files: baselineFiles,
    summary: `Cloned interface, graphics & motion from ${new URL(bp.sourceUrl).hostname}`,
    modelName: "cloner-blueprint-v3",
    mode: "local_engine",
    inputTokens: Math.ceil(clonePrompt.length / 4),
    outputTokens: 320,
    creditsCharged: 5,
  };
}

/**
 * Generates a working interactive web application clone from an app target description or preset.
 */
export async function cloneAppWithAi(
  appNameOrPrompt: string,
  customInstruction?: string,
): Promise<GenerationResult> {
  const fullPrompt = [
    appNameOrPrompt.trim(),
    customInstruction?.trim() ? `Extra requirements: ${customInstruction.trim()}` : "",
    "Build a complete, high-fidelity interactive web application clone including rich inline <svg> graphics/icons/charts/artwork, smooth CSS @keyframes motion and hover/drawer animations, realistic pre-populated data, working search/filters, modals/drawers, CRUD/cart/audio/chart controls, and localStorage persistence.",
  ]
    .filter(Boolean)
    .join("\n");

  return generateProjectFiles(fullPrompt, []);
}
