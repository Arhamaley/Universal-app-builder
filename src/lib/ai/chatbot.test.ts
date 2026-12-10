import { describe, expect, it, vi } from "vitest";
import { generateChatReply } from "./chatbot";

describe("AI Chatbot engine", () => {
  it("provides deterministic guidance and suggested prompts without GEMINI_API_KEY", async () => {
    const prevKey = process.env.GEMINI_API_KEY;
    delete process.env.GEMINI_API_KEY;

    try {
      const cloneHelp = await generateChatReply([
        { role: "user", content: "How do I clone a website from a URL?" },
      ]);
      expect(cloneHelp.mode).toBe("local_engine");
      expect(cloneHelp.reply).toContain("Clone a Website");

      const promptDraft = await generateChatReply(
        [{ role: "user", content: "Build a bakery menu website" }],
        { projectName: "Bakery Demo", activeVersionNumber: 1, filePaths: ["index.html"] },
      );
      expect(promptDraft.suggestedPrompt).toContain("Bakery Demo");
    } finally {
      if (prevKey !== undefined) process.env.GEMINI_API_KEY = prevKey;
    }
  });

  it("extracts BUILD_PROMPT directives cleanly from Gemini/Gemma chat responses", async () => {
    const prevKey = process.env.GEMINI_API_KEY;
    const prevFetch = globalThis.fetch;
    process.env.GEMINI_API_KEY = "test-chat-key";

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: "Try adding an interactive booking drawer.\n[[BUILD_PROMPT: Add a working table booking modal and menu filter tabs]]",
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    try {
      const res = await generateChatReply([
        { role: "user", content: "Improve my restaurant site" },
      ]);
      expect(res.mode).toBe("gemini");
      expect(res.reply).toBe("Try adding an interactive booking drawer.");
      expect(res.suggestedPrompt).toBe(
        "Add a working table booking modal and menu filter tabs",
      );
    } finally {
      globalThis.fetch = prevFetch;
      if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = prevKey;
    }
  });
});
