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

  // Remove external relative stylesheet/script tags that we inline directly into srcDoc
  baseHtml = baseHtml
    .replace(/<link[^>]+href=["'](?:\.\/)?[^"']+\.css["'][^>]*>/gi, "")
    .replace(/<script[^>]+src=["'](?:\.\/)?[^"']+\.(?:js|ts)["'][^>]*>\s*<\/script>/gi, "");

  const safeStyleTag = cssContent ? `<style>\n${cssContent}\n</style>` : "";
  const safeScriptTag = jsContent
    ? `<script>\ntry {\n${jsContent.replace(/<\/script/gi, "<\\/script")}\n} catch (err) { console.error("Preview runtime error:", err); }\n</script>`
    : "";

  const headInjection = `${SANDBOX_STORAGE_SHIM}\n${safeStyleTag}`;

  if (baseHtml.includes("</head>") && baseHtml.includes("</body>")) {
    return baseHtml
      .replace("</head>", `${headInjection}\n</head>`)
      .replace("</body>", `${safeScriptTag}\n</body>`);
  }

  return `<!DOCTYPE html><html lang="en"><head>${headInjection}</head><body>${baseHtml}${safeScriptTag}</body></html>`;
}
