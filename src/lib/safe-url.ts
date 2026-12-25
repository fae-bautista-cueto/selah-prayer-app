// eslint-disable-next-line no-control-regex
const CONTROL_CHARS_OR_SPACE_RE = /[\s\x00-\x1F\x7F]/;
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS_RE = /[\x00-\x1F\x7F]/;

/**
 * Validates an image URL for safe rendering in `<img>` / `<AvatarImage>` `src` attributes.
 * Allows only `https://` URLs (without whitespace or control characters) or safe
 * single-slash same-origin paths (`/...`, excluding protocol-relative `//...`).
 * Blocks `javascript:`, `data:`, `vbscript:`, `http:`, and malformed values.
 */
export function sanitizeSafeImageUrl(
  value: string | null | undefined,
  maxLen = 1000,
): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > maxLen) return null;
  if (CONTROL_CHARS_OR_SPACE_RE.test(trimmed)) return null;

  if (trimmed.startsWith("/")) {
    if (trimmed.startsWith("//")) return null;
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return null;
    return trimmed;
  } catch {
    return null;
  }
}

/**
 * Validates a hyperlink `href` for safe rendering in `<a>` elements.
 * Allows only `https:`, `tel:`, `sms:`, or safe root-relative paths (`/` or `/...`, excluding `//...`).
 * Blocks `javascript:`, `data:`, `vbscript:`, and protocol-relative open redirects.
 */
export function sanitizeSafeHref(value: string | null | undefined, maxLen = 1000): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > maxLen) return null;
  if (CONTROL_CHARS_RE.test(trimmed)) return null;

  if (trimmed === "/") return "/";
  if (trimmed.startsWith("/")) {
    if (trimmed.startsWith("//") || /\s/.test(trimmed)) return null;
    return trimmed;
  }

  if (/^(tel|sms):[+0-9A-Za-z\-()*#?&=%]+$/i.test(trimmed)) {
    return trimmed;
  }

  if (/\s/.test(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return null;
    return trimmed;
  } catch {
    return null;
  }
}
