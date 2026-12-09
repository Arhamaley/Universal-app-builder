import { describe, expect, it } from "vitest";
import { buildSandboxedPreviewHtml, scanFilesForSecrets } from "@/lib/preview/bundler";
import { STARTER_TEMPLATES } from "./catalog";

describe("starter template catalog", () => {
  it("contains 4 clean templates across categories with zero secret leaks", () => {
    expect(STARTER_TEMPLATES.length).toBeGreaterThanOrEqual(4);
    for (const tpl of STARTER_TEMPLATES) {
      expect(scanFilesForSecrets(tpl.files)).toEqual([]);
      const html = buildSandboxedPreviewHtml(tpl.files);
      expect(html).toContain("<html");
      expect(html).toContain("<style>");
    }
  });
});
