import { describe, expect, it, vi } from "vitest";
import { STARTER_TEMPLATES } from "@/lib/templates/catalog";
import {
  cloneAppWithAi,
  extractJsonFromModelText,
  generateProjectFiles,
  parseGeneratedOutput,
} from "./generator";

describe("generateProjectFiles (local builder engine and Gemini fallback)", () => {
  it("applies theme colors and injects requested sections without GEMINI_API_KEY", async () => {
    const previousKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;

    try {
      const result = await generateProjectFiles(
        "Switch to emerald light theme and add an FAQ and waitlist",
        STARTER_TEMPLATES[0].files,
      );

      expect(result.mode).toBe("local_engine");
      expect(result.creditsCharged).toBe(5);
      const html = result.files.find((f) => f.path === "index.html")?.content ?? "";
      const css = result.files.find((f) => f.path === "styles.css")?.content ?? "";
      expect(html).toContain('data-uab-section="faq"');
      expect(html).toContain('data-uab-section="waitlist"');
      expect(css).toContain("#10b981");
      expect(css).toContain("#f8fafc");
      expect(css).not.toContain("#e4e4e7");
    } finally {
      if (previousKey !== undefined) {
        process.env.GEMINI_API_KEY = previousKey;
      }
    }
  });

  it("builds a complete interactive app instead of pasting raw prompts when offline", async () => {
    const previousKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;

    try {
      const todo = await generateProjectFiles(
        "Build a modern todo list app",
        STARTER_TEMPLATES[0].files,
      );
      const todoHtml = todo.files.find((f) => f.path === "index.html")?.content ?? "";
      expect(todoHtml).toContain('id="task-form"');
      expect(todoHtml).not.toContain("<h1>Build a modern todo list app</h1>");
    } finally {
      if (previousKey !== undefined) {
        process.env.GEMINI_API_KEY = previousKey;
      }
    }
  });

  it("falls back to the next model when the primary model returns 503", async () => {
    const previousKey = process.env.GEMINI_API_KEY;
    const previousFetch = globalThis.fetch;
    process.env.GEMINI_API_KEY = "test-gemini-key";

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ error: { message: "high demand" } }),
          { status: 503, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        summary: "Updated hero copy",
                        files: [
                          {
                            path: "index.html",
                            language: "html",
                            content: "<h1>Fallback Worked</h1>",
                          },
                        ],
                      }),
                    },
                  ],
                },
              },
            ],
            usageMetadata: { promptTokenCount: 12, candidatesTokenCount: 24 },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );

    globalThis.fetch = fetchMock as unknown as typeof fetch;

    try {
      const result = await generateProjectFiles("Update hero", STARTER_TEMPLATES[0].files);
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(result.mode).toBe("gemini");
      expect(result.modelName).toBe("gemini-3.5-flash-lite");
      expect(result.files[0]?.content).toBe("<h1>Fallback Worked</h1>");
    } finally {
      globalThis.fetch = previousFetch;
      if (previousKey === undefined) {
        delete process.env.GEMINI_API_KEY;
      } else {
        process.env.GEMINI_API_KEY = previousKey;
      }
    }
  });

  it("extracts JSON from prose and falls back locally if every cloud model returns 503", async () => {
    const delimited = parseGeneratedOutput(
      `===SUMMARY===\nBuilt Lumina Bistro\n===FILE:index.html===\n<h1>Lumina</h1>\n===FILE:styles.css===\nh1 { color: amber; }\n===FILE:app.js===\nconsole.log("ready");\n===END===`,
    );
    expect(delimited.summary).toBe("Built Lumina Bistro");
    expect(delimited.files).toHaveLength(3);
    expect(delimited.files[1]?.language).toBe("css");

    expect(() =>
      parseGeneratedOutput(
        `===SUMMARY===\nCut\n===FILE:index.html===\n<html><body></body></html>\n===FILE:app.js===\nfunction render() { const x = \`<div>broken`,
      ),
    ).toThrow();

    const parsed = extractJsonFromModelText(
      'Here is your app:\n```json\n{"summary":"ok","files":[]}\n```',
    ) as { summary: string };
    expect(parsed.summary).toBe("ok");

    const previousKey = process.env.GEMINI_API_KEY;
    const previousFetch = globalThis.fetch;
    process.env.GEMINI_API_KEY = "test-gemini-key";

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({ error: { message: "high demand" } }),
        { status: 503, headers: { "Content-Type": "application/json" } },
      ),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    try {
      const result = await generateProjectFiles(
        "Switch to blue theme",
        STARTER_TEMPLATES[0].files,
      );
      expect(result.mode).toBe("local_engine");
      expect(result.summary).toContain("Cloud AI busy");
      const css = result.files.find((f) => f.path === "styles.css")?.content ?? "";
      expect(css).toContain("#3b82f6");

      const appCloneResult = await cloneAppWithAi("Clone Trello Kanban board app");
      expect(appCloneResult.files.length).toBeGreaterThanOrEqual(3);
      expect(appCloneResult.files[0]?.content).toContain("<html");

      const foodClone = await cloneAppWithAi("Clone foodpanda delivery website");
      expect(foodClone.files[0]?.content).toContain("cart-drawer");
      expect(foodClone.files[1]?.content).toContain("@keyframes");

      const spotifyClone = await cloneAppWithAi("Clone Spotify Music Player");
      expect(spotifyClone.files[0]?.content).toContain("eq-bars");
      expect(spotifyClone.files[2]?.content).toContain("AudioContext");

      const stripeClone = await cloneAppWithAi("Clone Stripe Billing & CRM");
      expect(stripeClone.files[0]?.content).toContain("rev-chart");
    } finally {
      globalThis.fetch = previousFetch;
      if (previousKey === undefined) {
        delete process.env.GEMINI_API_KEY;
      } else {
        process.env.GEMINI_API_KEY = previousKey;
      }
    }
  });
});
