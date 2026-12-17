import type { ProjectFile } from "@/lib/validation/project";

const SECRET_PATTERNS: readonly { name: string; regex: RegExp }[] = [
  { name: "Stripe Live Secret Key", regex: /\bsk_live_[A-Za-z0-9]{16,}\b/ },
  { name: "OpenAI API Key", regex: /\bsk-[A-Za-z0-9]{20,}\b/ },
  { name: "Google API Key", regex: /\bAIza[0-9A-Za-z_-]{25,}\b/ },
  { name: "GitHub Personal Token", regex: /\bghp_[A-Za-z0-9]{20,}\b/ },
];

export interface SecretFinding {
  path: string;
  secretType: string;
}

/**
 * Scans user-generated or edited project files for hardcoded secrets before publishing/exporting.
 */
export function scanFilesForSecrets(files: readonly ProjectFile[]): SecretFinding[] {
  const findings: SecretFinding[] = [];
  for (const file of files) {
    for (const pattern of SECRET_PATTERNS) {
      if (pattern.regex.test(file.content)) {
        findings.push({ path: file.path, secretType: pattern.name });
      }
    }
  }
  return findings;
}

const SANDBOX_STORAGE_SHIM = `<script>
(function () {
  function createMemoryStorage() {
    var store = Object.create(null);
    return {
      getItem: function (k) { return Object.prototype.hasOwnProperty.call(store, String(k)) ? store[String(k)] : null; },
      setItem: function (k, v) { store[String(k)] = String(v); },
      removeItem: function (k) { delete store[String(k)]; },
      clear: function () { store = Object.create(null); },
      key: function (i) { return Object.keys(store)[i] || null; },
      get length() { return Object.keys(store).length; }
    };
  }
  try {
    var testKey = "__uab_test__";
    window.localStorage.setItem(testKey, "1");
    window.localStorage.removeItem(testKey);
  } catch (e) {
    try {
      Object.defineProperty(window, "localStorage", { value: createMemoryStorage(), configurable: true });
      Object.defineProperty(window, "sessionStorage", { value: createMemoryStorage(), configurable: true });
    } catch (ignored) {}
  }
})();
</script>`;

const SANDBOX_IMAGE_RESILIENCE = `<script>
(function () {
  window.addEventListener("error", function (e) {
    var img = e.target;
    if (!img || img.tagName !== "IMG" || img.dataset.uabFallbackApplied) return;
    img.dataset.uabFallbackApplied = "1";
    var label = (img.getAttribute("alt") || "Visual Preview").slice(0, 28).replace(/[<>&"]/g, "");
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 220">' +
      '<rect width="400" height="220" rx="12" fill="#18181b"/>' +
      '<rect x="18" y="18" width="364" height="184" rx="10" fill="#27272a"/>' +
      '<circle cx="110" cy="110" r="34" fill="#6366f1" fill-opacity="0.25"/>' +
      '<circle cx="110" cy="110" r="18" fill="#6366f1"/>' +
      '<text x="165" y="116" fill="#e4e4e7" font-family="system-ui,sans-serif" font-size="16" font-weight="600">' + label + '</text>' +
      '</svg>';
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  }, true);
})();
</script>`;

function extractBodyInnerHtml(html: string): string {
  const match = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  return (match?.[1] ?? html)
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .trim();
}

function normalizePageKey(rawPath: string): string {
  return rawPath
    .replace(/^(\.\/|\/)+/, "")
    .replace(/\.html?$/i, "")
    .toLowerCase();
}

function buildSandboxNavigationGuard(files: readonly ProjectFile[]): string {
  const primaryPath =
    files.find((f) => f.path === "index.html")?.path ??
    files.find((f) => f.language === "html")?.path;

  const virtualPages: Record<string, string> = {};
  for (const file of files) {
    if (
      (file.language === "html" || file.path.endsWith(".html")) &&
      file.path !== primaryPath
    ) {
      const key = normalizePageKey(file.path);
      if (key) {
        virtualPages[key] = extractBodyInnerHtml(file.content);
      }
    }
  }

  const serializedPages = JSON.stringify(virtualPages).replace(/<\/script/gi, "<\\/script");

  return `<script>
(function () {
  var virtualPages = ${serializedPages};
  var rootBodyHtml = null;

  function showToast(msg) {
    try {
      var id = "__uab_preview_toast";
      var existing = document.getElementById(id);
      if (existing) existing.remove();
      var el = document.createElement("div");
      el.id = id;
      el.textContent = msg;
      el.style.cssText = "position:fixed;bottom:16px;right:16px;z-index:2147483647;background:#18181b;color:#f4f4f5;border:1px solid #3f3f46;padding:10px 14px;border-radius:10px;font:500 13px/1.4 system-ui,-apple-system,sans-serif;box-shadow:0 12px 30px rgba(0,0,0,0.35);max-width:320px;";
      document.body.appendChild(el);
      setTimeout(function () { if (el.parentNode) el.remove(); }, 2800);
    } catch (ignored) {}
  }

  function revealAndScroll(target) {
    if (!target) return false;
    var el = target;
    while (el && el !== document.body) {
      if (el.hasAttribute("hidden")) el.removeAttribute("hidden");
      if (getComputedStyle(el).display === "none") el.style.display = "block";
      el = el.parentElement;
    }
    target.scrollIntoView({ behavior: "smooth", block: "start" });
    return true;
  }

  function findSectionTarget(slug, label) {
    var keys = [slug, label].filter(Boolean).map(function (s) {
      return String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    });
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (!k) continue;
      var exact =
        document.getElementById(k) ||
        document.querySelector('[data-page="' + k + '"],[data-section="' + k + '"],[data-view="' + k + '"],[data-tab="' + k + '"]');
      if (exact) {
        if (exact.tagName === "BUTTON" || exact.getAttribute("role") === "tab") {
          exact.click();
          return true;
        }
        return revealAndScroll(exact);
      }
    }
    var normLabel = String(label || slug || "").trim().toLowerCase();
    if (normLabel.length >= 2) {
      var triggers = document.querySelectorAll("button,[role='tab'],[data-filter],[data-tab],[data-view]");
      for (var t = 0; t < triggers.length; t++) {
        if ((triggers[t].textContent || "").trim().toLowerCase() === normLabel) {
          triggers[t].click();
          return true;
        }
      }
      var headings = document.querySelectorAll("section,article,main,h1,h2,h3");
      for (var h = 0; h < headings.length; h++) {
        var txt = (headings[h].textContent || "").trim().toLowerCase();
        if (txt.indexOf(normLabel) !== -1) {
          return revealAndScroll(headings[h]);
        }
      }
    }
    return false;
  }

  document.addEventListener("DOMContentLoaded", function () {
    if (document.body && rootBodyHtml === null) {
      rootBodyHtml = document.body.innerHTML;
    }
  });

  document.addEventListener("click", function (e) {
    if (e.defaultPrevented) return;
    var anchor = e.target && e.target.closest ? e.target.closest("a[href]") : null;
    if (!anchor) return;
    var rawHref = (anchor.getAttribute("href") || "").trim();
    if (!rawHref || rawHref.indexOf("javascript:") === 0) return;

    var linkLabel = (anchor.textContent || "").trim();

    if (rawHref.charAt(0) === "#") {
      var hashId = rawHref.slice(1).trim();
      if (!hashId) {
        e.preventDefault();
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      var targetEl = document.getElementById(hashId);
      if (targetEl) {
        e.preventDefault();
        revealAndScroll(targetEl);
        return;
      }
      if (findSectionTarget(hashId, linkLabel)) {
        e.preventDefault();
        return;
      }
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    // Never allow relative or external links inside sandboxed srcDoc iframe to break with refused-to-connect
    e.preventDefault();

    if (/^(mailto:|tel:)/i.test(rawHref)) {
      showToast("Preview action: " + rawHref);
      return;
    }

    var slug = "";
    if (/^https?:\\/\\//i.test(rawHref)) {
      try {
        var parsedUrl = new URL(rawHref);
        slug = parsedUrl.pathname.replace(/^\\/|\\/$/g, "").replace(/\\.html?$/i, "").split("/").pop() || "";
      } catch (err) {
        slug = "";
      }
      if (slug && findSectionTarget(slug, linkLabel)) return;
      showToast("External link disabled in safe preview: " + rawHref);
      return;
    }

    slug = rawHref
      .split("#")[0]
      .split("?")[0]
      .replace(/^(\\.\\/|\\/)+/, "")
      .replace(/\\.html?$/i, "")
      .replace(/\\/$/, "")
      .toLowerCase();

    if ((!slug || slug === "index" || slug === "home") && rootBodyHtml !== null) {
      if (Object.keys(virtualPages).length > 0) {
        document.body.innerHTML = rootBodyHtml;
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    if (virtualPages[slug]) {
      if (rootBodyHtml === null) rootBodyHtml = document.body.innerHTML;
      document.body.innerHTML = virtualPages[slug];
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }

    if (findSectionTarget(slug, linkLabel)) {
      return;
    }

    showToast("Navigated to " + (linkLabel || "/" + slug));
  });

  document.addEventListener("submit", function (e) {
    if (e.defaultPrevented) return;
    e.preventDefault();
    showToast("Form submitted in sandbox preview.");
  });
})();
</script>`;
}

/**
 * Assembles a standalone HTML document from project files so it can render safely
 * inside an origin-isolated sandboxed iframe (`sandbox="allow-scripts"`).
 */
export function buildSandboxedPreviewHtml(files: readonly ProjectFile[]): string {
  const htmlFile =
    files.find((f) => f.path === "index.html") ??
    files.find((f) => f.language === "html");

  const cssContent = files
    .filter((f) => f.language === "css" || f.path.endsWith(".css"))
    .map((f) => f.content)
    .join("\n");

  const jsContent = files
    .filter(
      (f) =>
        f.path.endsWith(".js") ||
        (f.language === "ts" && !f.path.endsWith(".d.ts")),
    )
    .map((f) => f.content)
    .join("\n");

  let baseHtml =
    htmlFile?.content ??
    `<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8" /></head><body><main style="font-family:system-ui;padding:24px;"><h2>Empty Project</h2><p>Enter a prompt to generate your application.</p></main></body></html>`;

  // Remove external relative stylesheet/script tags that we inline directly into srcDoc,
  // plus external font/CSS/JS CDN links blocked by strict origin CSP inside srcDoc.
  baseHtml = baseHtml
    .replace(/<link[^>]+href=["'](?:\.\/)?[^"']+\.css["'][^>]*>/gi, "")
    .replace(/<link[^>]+rel=["'](?:preconnect|stylesheet)["'][^>]+href=["']https?:\/\/[^"']+["'][^>]*>/gi, "")
    .replace(/<link[^>]+href=["']https?:\/\/[^"']+["'][^>]+rel=["'](?:preconnect|stylesheet)["'][^>]*>/gi, "")
    .replace(/<script[^>]+src=["'][^"']+["'][^>]*>\s*<\/script>/gi, "")
    .replace(/<[^>]*$/, "");

  const helperResetTag = `<style>.hidden,[hidden]{display:none!important;}</style>`;
  const safeStyleTag = cssContent ? `${helperResetTag}\n<style>\n${cssContent}\n</style>` : helperResetTag;
  const safeScriptTag = jsContent
    ? `<script>\ntry {\n${jsContent.replace(/<\/script/gi, "<\\/script")}\n} catch (err) { console.error("Preview runtime error:", err); }\n</script>`
    : "";
  const navGuardTag = buildSandboxNavigationGuard(files);

  const headInjection = `${SANDBOX_STORAGE_SHIM}\n${SANDBOX_IMAGE_RESILIENCE}\n${safeStyleTag}`;

  if (/<\/head>/i.test(baseHtml) && /<\/body>/i.test(baseHtml)) {
    return baseHtml
      .replace(/<\/head>/i, () => `${headInjection}\n</head>`)
      .replace(/<\/body>(?![\s\S]*<\/body>)/i, () => `${safeScriptTag}\n${navGuardTag}\n</body>`);
  }

  if (/<\/head>/i.test(baseHtml)) {
    return (
      baseHtml.replace(/<\/head>/i, () => `${headInjection}\n</head>`) +
      `\n${safeScriptTag}\n${navGuardTag}\n</body></html>`
    );
  }

  return `<!DOCTYPE html><html lang="en"><head>${headInjection}</head><body>${baseHtml}${safeScriptTag}\n${navGuardTag}</body></html>`;
}
