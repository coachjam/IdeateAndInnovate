/**
 * Browser-and-server safe external URL normalizer.
 * - Rejects internal paths (/foo, #hash) and unsafe schemes (javascript:, data:, vbscript:, file:).
 * - Automatically prepends `https://` when a domain is provided without a protocol (e.g. `aurelith.com`).
 */
export function normalizeExternalUrl(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== "string") return null;
  let candidate = raw.trim();
  if (!candidate) return null;

  // Reject single-slash relative internal paths or hash fragments
  if ((candidate.startsWith("/") && !candidate.startsWith("//")) || candidate.startsWith("#")) {
    return null;
  }

  // Handle protocol-relative URLs
  if (candidate.startsWith("//")) {
    candidate = `https:${candidate}`;
  }

  // Check if an explicit scheme is present
  const schemeMatch = candidate.match(/^([a-zA-Z][a-zA-Z0-9+.-]*):/);
  if (schemeMatch) {
    const scheme = schemeMatch[1].toLowerCase();
    if (scheme !== "http" && scheme !== "https") {
      return null;
    }
  } else {
    candidate = `https://${candidate}`;
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    if (!parsed.hostname) {
      return null;
    }
    const isLocalhost = parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
    if (!isLocalhost && !parsed.hostname.includes(".")) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}
