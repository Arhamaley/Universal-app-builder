import { describe, expect, it } from "vitest";
import { buildProjectZip } from "./zip";

describe("buildProjectZip", () => {
  it("packages files into a valid PKZIP archive with expected headers", () => {
    const zip = buildProjectZip([
      { path: "index.html", language: "html", content: "<h1>Hello</h1>" },
      { path: "styles.css", language: "css", content: "body{margin:0;}" },
    ]);

    // Local file header starts with PK\x03\x04
    expect(zip[0]).toBe(0x50);
    expect(zip[1]).toBe(0x4b);
    expect(zip[2]).toBe(0x03);
    expect(zip[3]).toBe(0x04);

    // End of central directory signature PK\x05\x06 at the end (22 bytes)
    const eocdOffset = zip.length - 22;
    expect(zip[eocdOffset]).toBe(0x50);
    expect(zip[eocdOffset + 1]).toBe(0x4b);
    expect(zip[eocdOffset + 2]).toBe(0x05);
    expect(zip[eocdOffset + 3]).toBe(0x06);

    const decoded = new TextDecoder().decode(zip);
    expect(decoded).toContain("index.html");
    expect(decoded).toContain("styles.css");
    expect(decoded).toContain("<h1>Hello</h1>");
  });
});
