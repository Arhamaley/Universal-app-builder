/**
 * Verifies that state-changing requests (`POST`, `PATCH`, `PUT`, `DELETE`) with an Origin header
 * come from the same host to prevent Cross-Site Request Forgery (CSRF).
 */
export function isSameOriginRequest(
  method: string,
  originHeader: string | null,
  hostHeader: string | null,
): boolean {
  const safeMethods = new Set(["GET", "HEAD", "OPTIONS"]);
  if (safeMethods.has(method.toUpperCase())) return true;

  // Same-origin non-browser clients (curl/tests) may omit Origin; browsers send Origin on cross-site mutations
  if (!originHeader) return true;
  if (!hostHeader) return false;

  try {
    const originHost = new URL(originHeader).host.toLowerCase();
    return originHost === hostHeader.toLowerCase();
  } catch {
    return false;
  }
}
