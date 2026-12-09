import type { ProjectFile, ProjectFramework } from "@/lib/validation/project";

export interface AppTemplate {
  id: string;
  name: string;
  category: "SaaS" | "Dashboard" | "Marketing" | "Utility";
  description: string;
  framework: ProjectFramework;
  accentColor: string;
  files: ProjectFile[];
}

export const STARTER_TEMPLATES: readonly AppTemplate[] = [
  {
    id: "saas-launch-pad",
    name: "SaaS Launch Landing",
    category: "SaaS",
    description: "Modern hero, interactive pricing toggle, and waitlist signup card.",
    framework: "static_html",
    accentColor: "#6366f1",
    files: [
      {
        path: "index.html",
        language: "html",
        content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>LaunchPad SaaS</title>
</head>
<body>
  <div class="page">
    <nav class="nav">
      <div class="logo">LaunchPad</div>
      <div class="nav-links">
        <a href="#features">Features</a>
        <a href="#pricing">Pricing</a>
        <button class="btn-primary" id="cta-btn">Start Free Trial</button>
      </div>
    </nav>
    <header class="hero">
      <span class="badge">New in v2.0 — Built with Universal App Builder</span>
      <h1>Ship your SaaS product in days, not months.</h1>
      <p>Clean architecture, billing-ready components, and instant customer analytics out of the box.</p>
      <div class="hero-actions">
        <button class="btn-primary" id="hero-start">Get Started Free</button>
        <button class="btn-secondary" id="toggle-billing">Billing: Monthly</button>
      </div>
    </header>
    <section id="pricing" class="cards">
      <article class="card">
        <h3>Starter</h3>
        <p class="price" data-monthly="$19" data-yearly="$15">$19<span>/mo</span></p>
        <p class="muted">For solo founders launching their first MVP.</p>
      </article>
      <article class="card featured">
        <h3>Growth</h3>
        <p class="price" data-monthly="$49" data-yearly="$39">$49<span>/mo</span></p>
        <p class="muted">Team workspaces, custom domains, and priority AI speed.</p>
      </article>
    </section>
    <p id="status-banner" class="status" aria-live="polite"></p>
  </div>
</body>
</html>`,
      },
      {
        path: "styles.css",
        language: "css",
        content: `* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: system-ui, -apple-system, sans-serif; background: #09090b; color: #fafafa; line-height: 1.5; }
.page { max-width: 960px; margin: 0 auto; padding: 24px; }
.nav { display: flex; justify-content: space-between; align-items: center; padding-bottom: 40px; }
.logo { font-weight: 700; font-size: 1.15rem; letter-spacing: -0.02em; }
.nav-links { display: flex; gap: 20px; align-items: center; }
.nav-links a { color: #a1a1aa; text-decoration: none; font-size: 0.9rem; }
.hero { text-align: center; padding: 48px 0 40px; }
.badge { display: inline-block; background: rgba(99,102,241,0.16); color: #a5b4fc; border: 1px solid rgba(99,102,241,0.35); padding: 4px 12px; border-radius: 999px; font-size: 0.8rem; margin-bottom: 18px; }
.hero h1 { font-size: clamp(2rem, 4vw, 3rem); letter-spacing: -0.03em; margin-bottom: 14px; }
.hero p { color: #a1a1aa; max-width: 560px; margin: 0 auto 24px; }
.hero-actions { display: flex; gap: 12px; justify-content: center; flex-wrap: wrap; }
.btn-primary { background: #6366f1; color: white; border: none; padding: 10px 18px; border-radius: 8px; font-weight: 600; cursor: pointer; }
.btn-secondary { background: #18181b; color: #e4e4e7; border: 1px solid #27272a; padding: 10px 18px; border-radius: 8px; cursor: pointer; }
.cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 16px; margin-top: 24px; }
.card { background: #18181b; border: 1px solid #27272a; border-radius: 12px; padding: 24px; }
.card.featured { border-color: #6366f1; }
.price { font-size: 2rem; font-weight: 700; margin: 12px 0 8px; }
.price span { font-size: 0.9rem; color: #a1a1aa; font-weight: 400; }
.muted { color: #a1a1aa; font-size: 0.9rem; }
.status { text-align: center; margin-top: 20px; color: #a5b4fc; font-size: 0.9rem; min-height: 24px; }`,
      },
      {
        path: "app.js",
        language: "ts",
        content: `let yearly = false;
const toggleBtn = document.getElementById("toggle-billing");
const statusBanner = document.getElementById("status-banner");

if (toggleBtn) {
  toggleBtn.addEventListener("click", () => {
    yearly = !yearly;
    toggleBtn.textContent = yearly ? "Billing: Yearly (Save 20%)" : "Billing: Monthly";
    document.querySelectorAll(".price").forEach((el) => {
      const value = yearly ? el.getAttribute("data-yearly") : el.getAttribute("data-monthly");
      if (value) el.innerHTML = value + "<span>/mo</span>";
    });
  });
}

document.querySelectorAll("#cta-btn, #hero-start").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (statusBanner) {
      statusBanner.textContent = "Preview action triggered: Trial flow ready to connect to Stripe!";
    }
  });
});`,
      },
    ],
  },
  {
    id: "metrics-ops-dashboard",
    name: "Revenue & Ops Dashboard",
    category: "Dashboard",
    description: "KPI metrics bar, live filterable customer table, and status badges.",
    framework: "static_html",
    accentColor: "#10b981",
    files: [
      {
        path: "index.html",
        language: "html",
        content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>OpsMetrics Dashboard</title>
</head>
<body>
  <main class="shell">
    <header class="topbar">
      <div>
        <h1>Workspace Metrics</h1>
        <p class="sub">Real-time SaaS health snapshot</p>
      </div>
      <input id="search" type="search" placeholder="Filter customers..." />
    </header>
    <section class="kpis">
      <div class="kpi"><span>MRR</span><strong>$14,820</strong></div>
      <div class="kpi"><span>Active Workspaces</span><strong>312</strong></div>
      <div class="kpi"><span>AI Success Rate</span><strong>99.2%</strong></div>
    </section>
    <section class="table-wrap">
      <table>
        <thead>
          <tr><th>Workspace</th><th>Plan</th><th>Credits Used</th><th>Status</th></tr>
        </thead>
        <tbody id="rows"></tbody>
      </table>
    </section>
  </main>
</body>
</html>`,
      },
      {
        path: "styles.css",
        language: "css",
        content: `* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: system-ui, -apple-system, sans-serif; background: #0f172a; color: #f8fafc; padding: 24px; }
.shell { max-width: 900px; margin: 0 auto; }
.topbar { display: flex; justify-content: space-between; align-items: center; gap: 16px; margin-bottom: 24px; flex-wrap: wrap; }
.sub { color: #94a3b8; font-size: 0.9rem; }
input { background: #1e293b; border: 1px solid #334155; color: #f8fafc; padding: 8px 12px; border-radius: 8px; min-width: 220px; }
.kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 14px; margin-bottom: 24px; }
.kpi { background: #1e293b; border: 1px solid #334155; border-radius: 10px; padding: 16px; display: flex; flex-direction: column; gap: 6px; }
.kpi span { font-size: 0.8rem; color: #94a3b8; }
.kpi strong { font-size: 1.5rem; color: #34d399; }
.table-wrap { background: #1e293b; border: 1px solid #334155; border-radius: 10px; overflow: hidden; }
table { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
th, td { text-align: left; padding: 12px 16px; border-bottom: 1px solid #334155; }
th { color: #94a3b8; font-weight: 600; font-size: 0.8rem; text-transform: uppercase; }
.pill { display: inline-block; padding: 2px 8px; border-radius: 999px; font-size: 0.75rem; background: rgba(16,185,129,0.16); color: #34d399; }`,
      },
      {
        path: "app.js",
        language: "ts",
        content: `const records = [
  { name: "Acme Studio", plan: "Growth", credits: "1,420 / 5,000", status: "Active" },
  { name: "Northwind AI", plan: "Pro", credits: "8,900 / 20,000", status: "Active" },
  { name: "PixelCraft", plan: "Starter", credits: "340 / 1,000", status: "Trialing" },
];
const tbody = document.getElementById("rows");
const search = document.getElementById("search");

function render(filter = "") {
  if (!tbody) return;
  const q = filter.toLowerCase();
  const filtered = records.filter((r) => r.name.toLowerCase().includes(q) || r.plan.toLowerCase().includes(q));
  tbody.innerHTML = filtered
    .map((r) => \`<tr><td>\${r.name}</td><td>\${r.plan}</td><td>\${r.credits}</td><td><span class="pill">\${r.status}</span></td></tr>\`)
    .join("");
}

render();
if (search) {
  search.addEventListener("input", (e) => render(e.target.value));
}`,
      },
    ],
  },
  {
    id: "waitlist-changelog-hub",
    name: "Product Waitlist & Changelog",
    category: "Marketing",
    description: "Email waitlist collector with live counter and filterable release notes.",
    framework: "static_html",
    accentColor: "#8b5cf6",
    files: [
      {
        path: "index.html",
        language: "html",
        content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>NovaPulse Waitlist</title>
</head>
<body>
  <div class="wrap">
    <header class="hero">
      <span class="pill">Early Access • <strong id="count">1,284</strong> builders joined</span>
      <h1>Automate customer onboarding with zero code.</h1>
      <p>Join the private beta and get 3 months of Pro workflows free at launch.</p>
      <form id="waitlist-form" class="form">
        <input id="email-input" type="email" required placeholder="founder@startup.com" />
        <button type="submit">Join Waitlist</button>
      </form>
      <p id="form-msg" class="msg" aria-live="polite"></p>
    </header>
    <section class="releases">
      <h2>Recent Changelog</h2>
      <article class="release"><span>v0.9</span><div><strong>One-Click Templates</strong><p>Clone pre-built onboarding portals into any workspace.</p></div></article>
      <article class="release"><span>v0.8</span><div><strong>Role-Based Approvals</strong><p>Owner, Admin, Editor, and Viewer safety controls.</p></div></article>
    </section>
  </div>
</body>
</html>`,
      },
      {
        path: "styles.css",
        language: "css",
        content: `* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: system-ui, sans-serif; background: #09090b; color: #fafafa; padding: 36px 20px; }
.wrap { max-width: 720px; margin: 0 auto; }
.hero { text-align: center; margin-bottom: 44px; }
.pill { display: inline-block; padding: 5px 12px; border-radius: 999px; background: rgba(139,92,246,0.16); color: #c4b5fd; border: 1px solid rgba(139,92,246,0.35); font-size: 0.82rem; margin-bottom: 16px; }
h1 { font-size: clamp(1.9rem, 4vw, 2.7rem); letter-spacing: -0.03em; margin-bottom: 12px; }
p { color: #a1a1aa; }
.form { display: flex; gap: 10px; justify-content: center; margin-top: 22px; flex-wrap: wrap; }
input { min-width: 250px; padding: 10px 14px; border-radius: 8px; border: 1px solid #27272a; background: #18181b; color: #fafafa; }
button { padding: 10px 18px; border-radius: 8px; border: none; background: #8b5cf6; color: white; font-weight: 600; cursor: pointer; }
.msg { margin-top: 12px; font-size: 0.88rem; color: #c4b5fd; min-height: 20px; }
.releases { border-top: 1px solid #27272a; padding-top: 28px; display: flex; flex-direction: column; gap: 14px; }
.releases h2 { font-size: 1rem; color: #e4e4e7; }
.release { display: flex; gap: 14px; align-items: flex-start; background: #18181b; border: 1px solid #27272a; border-radius: 10px; padding: 14px; }
.release span { font-family: monospace; font-size: 0.8rem; color: #c4b5fd; background: rgba(139,92,246,0.15); padding: 3px 8px; border-radius: 6px; }`,
      },
      {
        path: "app.js",
        language: "ts",
        content: `let count = 1284;
const form = document.getElementById("waitlist-form");
const emailInput = document.getElementById("email-input");
const countEl = document.getElementById("count");
const msgEl = document.getElementById("form-msg");

if (form && emailInput && countEl && msgEl) {
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    count += 1;
    countEl.textContent = count.toLocaleString();
    msgEl.textContent = "Spot reserved for " + emailInput.value + "!";
    emailInput.value = "";
  });
}`,
      },
    ],
  },
  {
    id: "roi-pricing-calculator",
    name: "SaaS ROI & Usage Calculator",
    category: "Utility",
    description: "Interactive seat and usage estimator with instant monthly savings readout.",
    framework: "static_html",
    accentColor: "#f59e0b",
    files: [
      {
        path: "index.html",
        language: "html",
        content: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>ROI & Pricing Estimator</title>
</head>
<body>
  <main class="card">
    <h1>Estimate Your Plan & Savings</h1>
    <p class="sub">Slide team seats and monthly AI runs to calculate cost.</p>
    <label class="field">
      <span>Team Seats: <strong id="seats-val">5</strong></span>
      <input id="seats" type="range" min="1" max="50" value="5" />
    </label>
    <label class="field">
      <span>Monthly AI Builds: <strong id="runs-val">200</strong></span>
      <input id="runs" type="range" min="50" max="2000" step="50" value="200" />
    </label>
    <div class="summary">
      <div><span>Estimated Monthly Plan</span><strong id="total">$65/mo</strong></div>
      <div><span>Dev Hours Saved</span><strong id="hours">40 hrs</strong></div>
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
.card { width: 100%; max-width: 480px; background: #18181b; border: 1px solid #27272a; border-radius: 14px; padding: 28px; display: flex; flex-direction: column; gap: 18px; }
h1 { font-size: 1.4rem; }
.sub { color: #a1a1aa; font-size: 0.9rem; margin-top: -10px; }
.field { display: flex; flex-direction: column; gap: 8px; font-size: 0.9rem; }
input[type="range"] { accent-color: #f59e0b; width: 100%; }
.summary { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; background: #09090b; border: 1px solid #27272a; border-radius: 10px; padding: 16px; }
.summary span { display: block; font-size: 0.78rem; color: #a1a1aa; margin-bottom: 4px; }
.summary strong { font-size: 1.3rem; color: #fbbf24; }`,
      },
      {
        path: "app.js",
        language: "ts",
        content: `const seatsInput = document.getElementById("seats");
const runsInput = document.getElementById("runs");
const seatsVal = document.getElementById("seats-val");
const runsVal = document.getElementById("runs-val");
const totalEl = document.getElementById("total");
const hoursEl = document.getElementById("hours");

function recalc() {
  const seats = Number(seatsInput?.value ?? 5);
  const runs = Number(runsInput?.value ?? 200);
  if (seatsVal) seatsVal.textContent = String(seats);
  if (runsVal) runsVal.textContent = String(runs);
  const price = seats * 9 + Math.round(runs / 10);
  const hours = Math.round(runs * 0.2);
  if (totalEl) totalEl.textContent = "$" + price + "/mo";
  if (hoursEl) hoursEl.textContent = hours + " hrs";
}

seatsInput?.addEventListener("input", recalc);
runsInput?.addEventListener("input", recalc);
recalc();`,
      },
    ],
  },
];

export function getTemplateById(id: string): AppTemplate | undefined {
  return STARTER_TEMPLATES.find((tpl) => tpl.id === id);
}
