import { describe, expect, it } from "vitest";
import { buildSandboxedPreviewHtml, scanFilesForSecrets } from "./bundler";

describe("preview bundler and secret scanner", () => {
  it("inlines css and js into standalone preview html", () => {
    const html = buildSandboxedPreviewHtml([
      { path: "index.html", language: "html", content: "<html><head></head><body><h1>Hi</h1></body></html>" },
      { path: "styles.css", language: "css", content: "h1 { color: red; }" },
      { path: "app.js", language: "ts", content: "console.log('ok');" },
    ]);

    expect(html).toContain("<style>\nh1 { color: red; }\n</style>");
    expect(html).toContain("console.log('ok');");
    expect(html).toContain("createMemoryStorage");
  });

  it("strips relative styles.css and app.js tags when inlining", () => {
    const html = buildSandboxedPreviewHtml([
      {
        path: "index.html",
        language: "html",
        content:
          '<html><head><link rel="stylesheet" href="styles.css"></head><body><script src="app.js"></script></body></html>',
      },
      { path: "styles.css", language: "css", content: "body { color: #111; }" },
    ]);

    expect(html).not.toContain('href="styles.css"');
    expect(html).not.toContain('src="app.js"');
    expect(html).toContain("body { color: #111; }");
  });

  it("escapes closing script tags inside bundled javascript", () => {
    const html = buildSandboxedPreviewHtml([
      { path: "index.html", language: "html", content: "<html><head></head><body></body></html>" },
      { path: "app.js", language: "ts", content: 'const str = "<script>ok</script>";' },
    ]);
    expect(html).toContain("<\\/script>");
  });

  it("injects virtual page map and SPA navigation guard for multi-page links", () => {
    const html = buildSandboxedPreviewHtml([
      {
        path: "index.html",
        language: "html",
        content: '<html><head></head><body><a href="/about">About</a><a href="/menu">Menu</a></body></html>',
      },
      {
        path: "about.html",
        language: "html",
        content: "<html><body><h1>About Us</h1></body></html>",
      },
    ]);

    expect(html).toContain('"about":"<h1>About Us</h1>"');
    expect(html).toContain("findSectionTarget");
    expect(html).toContain("e.preventDefault()");
  });

  it("detects leaked secret keys in project files", () => {
    const findings = scanFilesForSecrets([
      {
        path: "app.js",
        language: "ts",
        content: 'const stripeKey = "sk_live_1234567890abcdefghij";',
      },
    ]);
    expect(findings).toHaveLength(1);
    expect(findings[0]?.secretType).toBe("Stripe Live Secret Key");
  });
});
