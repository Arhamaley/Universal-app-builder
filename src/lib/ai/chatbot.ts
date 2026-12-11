import { GEMINI_FALLBACK_MODELS } from "@/lib/ai/generator";
import { getActiveGeminiModel } from "@/lib/db/config";

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface ChatProjectContext {
  projectName?: string;
  activeVersionNumber?: number;
  filePaths?: string[];
  currentPage?: string;
}

export interface ChatbotReply {
  reply: string;
  suggestedPrompt?: string;
  modelName: string;
  mode: "gemini" | "local_engine";
}

const RETRYABLE_STATUS_CODES = new Set([400, 404, 429, 500, 502, 503, 504]);

function cleanModelReplyText(raw: string): string {
  // Strip any exposed self-check / chain-of-thought checklist bullets
  return raw
    .replace(/(?:^|\n)\s*\*?\s*(?:Friendly|Concise|2-5 sentences|Correct feature mentioned)\?\s*Yes\.?[^\n]*/gi, "")
    .trim();
}

function extractSuggestedPrompt(rawText: string): {
  reply: string;
  suggestedPrompt?: string;
} {
  const match = rawText.match(/\[\[BUILD_PROMPT:\s*([\s\S]*?)\]\]/i);
  if (!match) {
    return { reply: cleanModelReplyText(rawText) };
  }
  const suggestedPrompt = match[1]?.trim();
  const reply = cleanModelReplyText(rawText.replace(match[0], ""));
  return {
    reply: reply || "Here is a ready-to-apply prompt for your project:",
    suggestedPrompt: suggestedPrompt || undefined,
  };
}

function buildChatbotSystemInstruction(ctx?: ChatProjectContext): string {
  const pageHint = ctx?.currentPage ? `Current page: ${ctx.currentPage}.` : "";
  const projectHint = ctx?.projectName
    ? `Active Studio project: "${ctx.projectName}" (v${ctx.activeVersionNumber ?? 1}), files: [${(ctx.filePaths ?? []).join(", ")}].`
    : "No Studio project currently selected (user may be on Home or Settings).";

  return [
    "You are the friendly, concise AI Assistant built into Universal App Builder.",
    "Help users clone websites by URL, clone interactive apps (using presets or custom app names/links), write great prompts, fix UI/navigation issues, and customize their apps.",
    "Features inside Universal App Builder you can guide users to use:",
    "- Home -> choose 'Clone Existing' or 'Generate New', then choose 'Web (URL)' or 'App'.",
    "- 'Clone Existing' + 'Web (URL)': paste any public website URL to clone its interface & working controls.",
    "- 'Clone Existing' + 'App': pick Spotify, Notion, Trello, Slack, Instagram, Stripe CRM, or enter any app name/URL.",
    "- Studio: Edit tab (AI prompt + quick polish), Clone tab (clone site/app into project), History tab (restore versions), Code tab, Live Preview, Share Public Link, Export ZIP.",
    pageHint,
    projectHint,
    "Keep answers clear, beginner-friendly, and concise (2-5 short sentences or brief bullets).",
    "When the user asks to design, add, modify, or fix a feature for their website/app, optionally include ONE clean actionable prompt at the very end using this exact tag so they can apply it in one click:",
    "[[BUILD_PROMPT: clear actionable instruction for Studio]]",
  ]
    .filter(Boolean)
    .join("\n");
}

function runLocalChatbot(
  messages: readonly ChatMessage[],
  ctx?: ChatProjectContext,
  prefix?: string,
): ChatbotReply {
  const latest = messages[messages.length - 1]?.content.trim() ?? "";
  const lower = latest.toLowerCase();
  const note = prefix ? `${prefix} ` : "";

  if (lower.includes("clone") && (lower.includes("website") || lower.includes("url") || lower.includes("link"))) {
    return {
      reply:
        `${note}To clone an existing website: paste its link (for example https://stripe.com) into the "Clone a Website" box on Home or inside Studio -> Clone, pick "AI Full Clone" for working buttons & forms, and click Clone Website.`,
      modelName: "local-assistant-v1",
      mode: "local_engine",
    };
  }

  if (lower.includes("clone") && lower.includes("app")) {
    return {
      reply:
        `${note}Use the separate "Clone an App" box to pick an app preset like Spotify, Notion, Trello, Slack, Instagram, or Stripe CRM—or type any custom app name/URL and click Clone App.`,
      modelName: "local-assistant-v1",
      mode: "local_engine",
    };
  }

  if (
    lower.includes("refused") ||
    lower.includes("not working") ||
    ((lower.includes("menu") || lower.includes("link")) &&
      (lower.includes("fix") || lower.includes("click") || lower.includes("broken")))
  ) {
    return {
      reply:
        `${note}All preview links and forms run safely inside our in-frame navigation router so they scroll to matching sections or switch views smoothly without leaving the page. You can also ask Studio to convert every navbar item into interactive tabs with full content.`,
      suggestedPrompt:
        "Ensure every navigation item (Home, Features, About, Menu, Pricing, Contact) switches active section views smoothly with full working content and interactive forms.",
      modelName: "local-assistant-v1",
      mode: "local_engine",
    };
  }

  if (
    lower.includes("add") ||
    lower.includes("build") ||
    lower.includes("create") ||
    lower.includes("design") ||
    lower.includes("prompt")
  ) {
    const cleanTopic = latest.replace(/^(can you|please|help me|write a prompt for)\s*/i, "").trim();
    const suggested = ctx?.projectName
      ? `Update ${ctx.projectName}: ${cleanTopic}. Include responsive layout, working interactive controls, and clear visual feedback.`
      : `Build a complete responsive interactive ${cleanTopic || "modern website"} with working navigation tabs, interactive forms, and clean dark/light contrast.`;

    return {
      reply: `${note}I drafted an optimized builder prompt you can apply right away:`,
      suggestedPrompt: suggested,
      modelName: "local-assistant-v1",
      mode: "local_engine",
    };
  }

  return {
    reply: `${note}I can help you clone a website from a link, clone an interactive app, write a clear prompt for a new site, or improve ${
      ctx?.projectName ? `"${ctx.projectName}"` : "your project"
    }. Tell me what you want to build or fix!`,
    modelName: "local-assistant-v1",
    mode: "local_engine",
  };
}

async function requestGoogleChat(
  modelName: string,
  apiKey: string,
  systemInstruction: string,
  messages: readonly ChatMessage[],
): Promise<ChatbotReply> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25_000);
  const isGemma = modelName.startsWith("gemma-");

  const recent = messages.slice(-10);
  const contents = isGemma
    ? [
        {
          role: "user",
          parts: [
            {
              text: `${systemInstruction}\n\nConversation:\n${recent
                .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content}`)
                .join("\n")}\n\nAssistant:`,
            },
          ],
        },
      ]
    : recent.map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      }));

  const body = isGemma
    ? {
        contents,
        generationConfig: { temperature: 0.4, maxOutputTokens: 1024 },
      }
    : {
        systemInstruction: { parts: [{ text: systemInstruction }] },
        contents,
        generationConfig: { temperature: 0.4, maxOutputTokens: 1024 },
      };

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        signal: controller.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      },
    );

    if (!res.ok) {
      const err = new Error(`Chat model ${modelName} returned ${res.status}`) as Error & {
        retryable?: boolean;
        statusCode?: number;
      };
      err.retryable = RETRYABLE_STATUS_CODES.has(res.status);
      err.statusCode = res.status;
      throw err;
    }

    const payload = (await res.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string; thought?: boolean }> };
      }>;
    };
    const parts = payload.candidates?.[0]?.content?.parts ?? [];
    const nonThought = parts
      .filter((p) => !p.thought && typeof p.text === "string")
      .map((p) => p.text ?? "")
      .join("\n")
      .trim();
    const rawText = nonThought || parts[0]?.text;
    if (!rawText) {
      const emptyErr = new Error(`Chat model ${modelName} returned empty output.`) as Error & {
        retryable?: boolean;
      };
      emptyErr.retryable = true;
      throw emptyErr;
    }

    const parsed = extractSuggestedPrompt(rawText);
    return {
      reply: parsed.reply,
      suggestedPrompt: parsed.suggestedPrompt,
      modelName,
      mode: "gemini",
    };
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      const timeoutErr = new Error(`Chat model ${modelName} timed out.`) as Error & {
        retryable?: boolean;
      };
      timeoutErr.retryable = true;
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Generates an AI Chatbot response across conversation turns with multi-model fallback
 * and automatic deterministic offline assistance when cloud AI is unavailable.
 */
export async function generateChatReply(
  messages: readonly ChatMessage[],
  projectContext?: ChatProjectContext,
): Promise<ChatbotReply> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return runLocalChatbot(messages, projectContext);
  }

  const systemInstruction = buildChatbotSystemInstruction(projectContext);
  const primary = getActiveGeminiModel();
  const candidates = [
    primary,
    ...GEMINI_FALLBACK_MODELS.filter((m) => m !== primary),
  ];

  for (const modelName of candidates) {
    try {
      return await requestGoogleChat(modelName, apiKey, systemInstruction, messages);
    } catch (err) {
      const statusCode =
        typeof err === "object" && err !== null && "statusCode" in err
          ? (err as { statusCode?: number }).statusCode
          : undefined;
      if (statusCode === 401 || statusCode === 403) {
        break;
      }
      const retryable =
        typeof err === "object" &&
        err !== null &&
        "retryable" in err &&
        (err as { retryable?: boolean }).retryable === true;
      if (!retryable) {
        break;
      }
    }
  }

  return runLocalChatbot(messages, projectContext, "[Offline Helper]");
}
