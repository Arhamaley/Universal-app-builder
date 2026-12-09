import { describe, expect, it } from "vitest";
import {
  buildClonedFilesFromBlueprint,
  clonePublicUrlToFiles,
  extractBlueprintFromHtml,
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

  it("blocks private/SSRF URLs before making any network request", async () => {
    await expect(clonePublicUrlToFiles("http://127.0.0.1:8080")).rejects.toThrow(
      /Internal or private/,
    );
    await expect(clonePublicUrlToFiles("http://169.254.169.254/latest")).rejects.toThrow(
      /Internal or private/,
    );
  });
});
