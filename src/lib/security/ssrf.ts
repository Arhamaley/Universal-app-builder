import dns from "node:dns/promises";
import net from "node:net";

/**
 * Validates user-supplied URLs before server-side fetching (e.g., website cloning)
 * to block Server-Side Request Forgery (SSRF) against local or cloud-internal networks.
 */

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "127.0.0.1",
  "0.0.0.0",
  "::1",
  "metadata.google.internal",
  "169.254.169.254",
]);

function isPrivateIpv4(hostname: string): boolean {
  const parts = hostname.split(".").map(Number);
  if (parts.length !== 4 || parts.some((part) => Number.isNaN(part) || part < 0 || part > 255)) {
    return false;
  }

  const [a, b] = parts;
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 0) return true;
  return false;
}

function isPrivateIpv6(hostname: string): boolean {
  const normalized = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (normalized.startsWith("::ffff:")) {
    const tail = normalized.slice(7);
    if (isPrivateIpv4(tail)) return true;
    // WHATWG URL normalizes ::ffff:a.b.c.d into ::ffff:XXYY:ZZWW hex groups
    const hexParts = tail.split(":");
    if (hexParts.length === 2 && hexParts.every((p) => /^[0-9a-f]{1,4}$/.test(p))) {
      const hi = Number.parseInt(hexParts[0]!, 16);
      const lo = Number.parseInt(hexParts[1]!, 16);
      const dotted = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
      if (isPrivateIpv4(dotted)) return true;
    }
  }
  return (
    normalized === "::1" ||
    normalized === "::" ||
    normalized.startsWith("fc") ||
    normalized.startsWith("fd") ||
    normalized.startsWith("fe80:")
  );
}

function isNonCanonicalIpLiteral(hostname: string): boolean {
  // Block single-integer (e.g. 2130706433), hex (0x7f000001), or octal IP obfuscation
  if (/^\d+$/.test(hostname) || /^0x[0-9a-f]+$/i.test(hostname)) {
    return true;
  }
  if (/^0\d+\./.test(hostname)) {
    return true;
  }
  return false;
}

export function isPrivateIpAddress(ip: string): boolean {
  const version = net.isIP(ip);
  if (version === 4) return isPrivateIpv4(ip);
  if (version === 6) return isPrivateIpv6(ip);
  return true;
}

export interface SafeUrlResult {
  valid: boolean;
  normalizedUrl?: string;
  reason?: string;
}

export function validateExternalCloneUrl(rawUrl: string): SafeUrlResult {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { valid: false, reason: "Please enter a valid URL (for example, https://example.com)." };
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return { valid: false, reason: "Only HTTP and HTTPS URLs are supported." };
  }

  if (parsed.username || parsed.password) {
    return { valid: false, reason: "URLs with embedded credentials are not allowed." };
  }

  const host = parsed.hostname.toLowerCase().replace(/\.+$/, "");
  if (
    BLOCKED_HOSTNAMES.has(host) ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    isNonCanonicalIpLiteral(host) ||
    isPrivateIpv4(host) ||
    isPrivateIpv6(host)
  ) {
    return { valid: false, reason: "Internal or private network addresses cannot be accessed." };
  }

  return { valid: true, normalizedUrl: parsed.toString() };
}

/**
 * Resolves DNS for a validated URL and blocks hostnames pointing to private/internal IPs
 * (prevents DNS rebinding SSRF attacks).
 */
export async function assertSafePublicDns(normalizedUrl: string): Promise<void> {
  const hostname = new URL(normalizedUrl).hostname;
  if (net.isIP(hostname) !== 0) {
    if (isPrivateIpAddress(hostname)) {
      throw new Error("Internal or private network addresses cannot be accessed.");
    }
    return;
  }

  const records = await dns.lookup(hostname, { all: true });
  if (records.length === 0) {
    throw new Error("Could not resolve target hostname.");
  }

  for (const record of records) {
    if (isPrivateIpAddress(record.address)) {
      throw new Error("Target hostname resolved to a private or internal IP address.");
    }
  }
}
