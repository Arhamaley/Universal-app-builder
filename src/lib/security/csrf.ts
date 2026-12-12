/**
 * Verifies that state-changing requests (`POST`, `PATCH`, `PUT`, `DELETE`)
 * originate from the same host to prevent Cross-Site Request Forgery (CSRF).
 */
export function isSameOriginRequest(
  method: string,
  originHeader: string | null,
  hostHeader: string | null,
  refererHeader?: string | null,
  secFetchSite?: string | null,
): boolean {
  const safeMethods = new Set(["GET", "HEAD", "OPTIONS"]);
  if (safeMethods.has(method.toUpperCase())) return true;

  const fetchSite = secFetchSite?.trim().toLowerCase();
  if (fetchSite && fetchSite !== "same-origin" && fetchSite !== "same-site" && fetchSite !== "none") {
    return false;
  }

  if (originHeader) {
    if (!hostHeader) return false;
    try {
      const originHost = new URL(originHeader).host.toLowerCase();
      return originHost === hostHeader.toLowerCase();
    } catch {
      return false;
    }
  }

  if (refererHeader) {
    if (!hostHeader) return false;
    try {
      const refHost = new URL(refererHeader).host.toLowerCase();
      return refHost === hostHeader.toLowerCase();
    } catch {
      return false;
    }
  }

  // Non-browser server/test callers omit Origin, Referer, and Sec-Fetch-Site headers
  return true;
}
