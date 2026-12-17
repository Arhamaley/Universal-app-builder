import { describe, expect, it } from "vitest";
import {
  APP_CLONE_PRESETS,
  buildClonedFilesFromBlueprint,
  clonePublicUrlToFiles,
  extractBlueprintFromHtml,
  findAppPreset,
} from "./extract";

describe("URL layout cloner", () => {
  it("extracts title, meta description, headings, and nav links from HTML", () => {
    const html = `<!DOCTYPE html>
    <html>
      <head>
        <title>Acme Cloud Platform</title>
        <meta name="description" content="Deploy faster with zero config." />
      </head>
      <body>
        <nav><a href="/docs">Docs</a><a href="/pricing">Pricing</a></nav>
        <h1>Ship Apps in Minutes</h1>
        <h2>Built for Teams</h2>
        <h2>Instant Rollbacks</h2>
      </body>
    </html>`;

    const bp = extractBlueprintFromHtml("https://acme.example.com", html);
    expect(bp.title).toBe("Acme Cloud Platform");
    expect(bp.description).toBe("Deploy faster with zero config.");
    expect(bp.headings).toEqual([
      "Ship Apps in Minutes",
      "Built for Teams",
      "Instant Rollbacks",
    ]);
    expect(bp.links).toEqual(["Docs", "Pricing"]);

    const files = buildClonedFilesFromBlueprint(bp);
    expect(files).toHaveLength(3);
    expect(files[0]?.content).toContain("Ship Apps in Minutes");
    expect(files[0]?.content).toContain("Built for Teams");
  });

  it("extracts theme colors, sections, and forms and resolves app presets", () => {
    const html = `<!DOCTYPE html>
    <html>
      <head>
        <title>Nova Studio</title>
        <meta name="theme-color" content="#10b981" />
        <style>body { background-color: #09090b; color: #ffffff; }</style>
      </head>
      <body>
        <section>
          <h2>Interactive Features</h2>
          <p>Create real-time dashboards and shareable prototypes in seconds.</p>
          <ul><li>Instant Preview</li><li>Code Export</li></ul>
        </section>
        <form><input placeholder="Work email" /><button>Join Beta</button></form>
      </body>
    </html>`;

    const bp = extractBlueprintFromHtml("https://nova.example.com", html);
    expect(bp.theme.isDark).toBe(true);
    expect(bp.theme.accentColor).toBe("#10b981");
    expect(bp.sections[0]?.heading).toBe("Interactive Features");
    expect(bp.forms[0]?.submitLabel).toBe("Join Beta");

    const files = buildClonedFilesFromBlueprint(bp);
    expect(files[0]?.content).toContain("Join Beta");
    expect(files[1]?.content).toContain("#10b981");
    expect(files[2]?.content).toContain("clone-form");

    expect(APP_CLONE_PRESETS.length).toBeGreaterThanOrEqual(5);
    expect(findAppPreset("spotify")?.id).toBe("spotify");
    expect(findAppPreset("https://open.spotify.com/playlist/123")?.id).toBe("spotify");
    expect(findAppPreset("trello.com")?.id).toBe("trello");
  });

  it("extracts images, sanitized inline SVGs, motion tokens, and interactive widgets", () => {
    const html = `<!DOCTYPE html>
    <html>
      <head>
        <title>Aura Bistro</title>
        <meta property="og:image" content="/images/hero-dish.jpg" />
        <style>
          @keyframes floatIn { from { opacity: 0; } to { opacity: 1; } }
          body { font-family: Inter, sans-serif; border-radius: 28px; }
        </style>
      </head>
      <body>
        <header>
          <img class="logo" src="/brand-logo.png" alt="Aura Logo" />
          <svg viewBox="0 0 24 24"><script>alert(1)</script><circle cx="12" cy="12" r="10"/></svg>
        </header>
        <section>
          <h2>Chef Specials</h2>
          <img src="https://cdn.example.com/pasta.jpg" alt="Truffle Pasta" width="400" height="300" />
          <p>Handmade pasta and wood-fired plates delivered warm with live tracking.</p>
          <button>Order Now</button>
        </section>
      </body>
    </html>`;

    const bp = extractBlueprintFromHtml("https://aura.example.com", html);
    expect(bp.heroImage).toBe("https://aura.example.com/images/hero-dish.jpg");
    expect(bp.logoUrl).toBe("https://aura.example.com/brand-logo.png");
    expect(bp.images.some((i) => i.url === "https://cdn.example.com/pasta.jpg")).toBe(true);
    expect(bp.inlineSvgs).toHaveLength(1);
    expect(bp.inlineSvgs[0]).not.toContain("<script>");
    expect(bp.designTokens.hasAnimations).toBe(true);
    expect(bp.designTokens.layoutArchetype).toBe("storefront");

    const files = buildClonedFilesFromBlueprint(bp);
    expect(files[0]?.content).toContain("https://aura.example.com/images/hero-dish.jpg");
    expect(files[0]?.content).toContain('id="detail-modal"');
    expect(files[1]?.content).toContain("@keyframes fadeSlideUp");
  });

  it("blocks private/SSRF URLs before making any network request", async () => {
    await expect(clonePublicUrlToFiles("http://127.0.0.1:8080")).rejects.toThrow(
      /Internal or private/,
    );
    await expect(clonePublicUrlToFiles("http://169.254.169.254/latest")).rejects.toThrow(
      /Internal or private/,
    );
  });
});
