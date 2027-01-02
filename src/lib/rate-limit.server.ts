/**
 * Lightweight, bounded in-memory rate limiter and request input sanitizers
 * for server-only AI and Truth Search endpoints.
 *
 * Designed to prevent anonymous visitors or scripts from exhausting Gemini AI
 * or upstream Bible API quotas while staying effortless for normal readers.
 */

export type RateLimitDecision = {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
};

export type RateLimiterOptions = {
  /** Maximum requests allowed within `windowMs`. */
  maxRequests: number;
  /** Window duration in milliseconds. */
  windowMs: number;
  /** Hard cap on tracked keys to prevent memory exhaustion under IP spoofing. */
  maxKeys?: number;
};

type WindowEntry = {
  timestamps: number[];
  lastSeen: number;
};

const DEFAULT_MAX_KEYS = 5_000;

export function createRateLimiter(options: RateLimiterOptions) {
  const maxRequests = Math.max(1, Math.trunc(options.maxRequests));
  const windowMs = Math.max(1_000, Math.trunc(options.windowMs));
  const maxKeys = Math.max(100, Math.trunc(options.maxKeys ?? DEFAULT_MAX_KEYS));
  const store = new Map<string, WindowEntry>();

  function pruneIfNeeded(now: number) {
    if (store.size < maxKeys) return;
    const cutoff = now - windowMs;
    for (const [key, entry] of store) {
      if (entry.lastSeen < cutoff) {
        store.delete(key);
      }
    }
    // If still above cap after removing expired entries, evict oldest keys.
    while (store.size >= maxKeys) {
      const oldestKey = store.keys().next().value;
      if (oldestKey === undefined) break;
      store.delete(oldestKey);
    }
  }

  function check(rawKey: string, now = Date.now()): RateLimitDecision {
    const key = (rawKey || "anonymous").trim().slice(0, 128) || "anonymous";
    const cutoff = now - windowMs;
    const existing = store.get(key);
    const active = existing ? existing.timestamps.filter((ts) => ts > cutoff) : [];

    if (active.length >= maxRequests) {
      const oldestActive = active[0] ?? now;
      const retryAfterMs = Math.max(1_000, oldestActive + windowMs - now);
      store.set(key, { timestamps: active, lastSeen: now });
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.ceil(retryAfterMs / 1_000),
      };
    }

    pruneIfNeeded(now);
    active.push(now);
    store.set(key, { timestamps: active, lastSeen: now });

    return {
      allowed: true,
      remaining: Math.max(0, maxRequests - active.length),
      retryAfterSeconds: 0,
    };
  }

  function size(): number {
    return store.size;
  }

  function clear(): void {
    store.clear();
  }

  return { check, size, clear };
}

const IPV4_REGEX = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;
const IPV6_REGEX = /^[0-9a-fA-F:]{2,45}$/;

function isValidIpLiteral(candidate: string): boolean {
  const trimmed = candidate.trim();
  if (!trimmed || trimmed.length > 64) return false;
  const v4 = trimmed.match(IPV4_REGEX);
  if (v4) {
    return v4.slice(1).every((octet) => {
      const n = Number(octet);
      return Number.isInteger(n) && n >= 0 && n <= 255;
    });
  }
  return trimmed.includes(":") && IPV6_REGEX.test(trimmed);
}

function isPrivateOrLoopbackIp(ip: string): boolean {
  const lower = ip.toLowerCase();
  if (lower === "::1" || lower.startsWith("fe80:") || lower.startsWith("fc") || lower.startsWith("fd")) {
    return true;
  }
  const v4 = lower.match(IPV4_REGEX);
  if (!v4) return false;
  const [a, b] = [Number(v4[1]), Number(v4[2])];
  if (a === 10 || a === 127 || a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 192 && b === 168) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT / internal proxy
  return false;
}

export type ClientIpInfo = {
  ip: string;
  /** True only when the IP came from Cloudflare's authoritative cf-connecting-ip header. */
  trustedEdge: boolean;
};

/**
 * Extracts a validated client IP and edge-trust flag from request headers.
 * Always prioritizes Cloudflare's authoritative `cf-connecting-ip` header over
 * spoofable `x-forwarded-for` / `x-real-ip` headers. When falling back to
 * `x-forwarded-for`, chooses the rightmost non-private valid IP so clients
 * cannot forge a leading hop to bypass rate limits.
 */
export function extractClientIpInfo(request?: Request | null): ClientIpInfo {
  if (!request?.headers) return { ip: "anonymous", trustedEdge: false };

  const cfIp = request.headers.get("cf-connecting-ip")?.trim();
  if (cfIp && isValidIpLiteral(cfIp)) {
    return { ip: cfIp.slice(0, 64), trustedEdge: true };
  }

  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp && isValidIpLiteral(realIp)) {
    return { ip: realIp.slice(0, 64), trustedEdge: false };
  }

  const xff = request.headers.get("x-forwarded-for");
  if (xff) {
    const hops = xff
      .split(",")
      .map((part) => part.trim())
      .filter((part) => isValidIpLiteral(part));

    if (hops.length > 0) {
      // Pick the rightmost public/non-private hop to resist forged leading X-Forwarded-For values.
      for (let i = hops.length - 1; i >= 0; i--) {
        if (!isPrivateOrLoopbackIp(hops[i])) {
          return { ip: hops[i].slice(0, 64), trustedEdge: false };
        }
      }
      return { ip: hops[hops.length - 1].slice(0, 64), trustedEdge: false };
    }
  }

  return { ip: "anonymous", trustedEdge: false };
}

/**
 * Extracts a normalized client identifier from standard reverse-proxy headers.
 * Prioritizes Cloudflare's trusted `cf-connecting-ip` header over spoofable proxy headers.
 */
export function extractClientIp(request?: Request | null): string {
  return extractClientIpInfo(request).ip;
}

/**
 * Strips ASCII control characters and collapses excessive whitespace from
 * user-supplied search queries before validation or AI prompt interpolation.
 */
export function sanitizeSearchInput(raw: string, maxLength = 300): string {
  // Remove C0 control chars and DEL (\u0000-\u001F, \u007F)
  let cleaned = "";
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    if ((code >= 0 && code <= 31) || code === 127) {
      cleaned += " ";
    } else {
      cleaned += raw[i];
    }
  }
  return cleaned.replace(/\s+/g, " ").trim().slice(0, maxLength);
}

/**
 * Strips dangerous ASCII control characters (C0 + DEL) from multi-line text
 * inputs such as feedback or report reasons while preserving normal newlines.
 */
export function sanitizeMultilineInput(raw: string, maxLength = 2000): string {
  const normalized = raw.replace(/\r\n?/g, "\n");
  let cleaned = "";
  for (let i = 0; i < normalized.length; i++) {
    const code = normalized.charCodeAt(i);
    if (code === 10 || code === 9) {
      cleaned += normalized[i];
    } else if ((code >= 0 && code <= 31) || code === 127) {
      // Drop control characters
    } else {
      cleaned += normalized[i];
    }
  }
  return cleaned.trim().slice(0, maxLength);
}

/** Strict allowlist for Bible translation identifiers (e.g. "web", "eng_bsb", "fin-wp"). */
export function isValidTranslationIdInput(value: string): boolean {
  return /^[a-z0-9_-]{2,32}$/i.test(value.trim());
}

/** Strict allowlist for Bible book names/slugs to prevent path injection into upstream APIs. */
export function isValidBibleBookInput(value: string): boolean {
  return /^[1-3]?\s?[a-zA-Z][a-zA-Z0-9\s'-]{0,58}$/.test(value.trim());
}

// Endpoint-scoped server rate limiters
const discoverAiBurstLimiter = createRateLimiter({
  maxRequests: 3,
  windowMs: 30 * 1_000, // 3 uncached AI searches per 30 seconds per IP (burst guard)
});

const discoverAiLimiter = createRateLimiter({
  maxRequests: 8,
  windowMs: 5 * 60 * 1_000, // 8 uncached AI searches per 5 minutes per IP
});

const discoverAiHourlyLimiter = createRateLimiter({
  maxRequests: 25,
  windowMs: 60 * 60 * 1_000, // 25 uncached AI searches per hour per IP
});

const discoverAiUserLimiter = createRateLimiter({
  maxRequests: 12,
  windowMs: 5 * 60 * 1_000, // 12 uncached AI searches per 5 minutes per authenticated user
});

const untrustedDiscoverAiLimiter = createRateLimiter({
  maxRequests: 20,
  windowMs: 5 * 60 * 1_000, // Shared cap when cf-connecting-ip is absent (blocks header rotation)
});

const discoverCachedLimiter = createRateLimiter({
  maxRequests: 60,
  windowMs: 5 * 60 * 1_000, // 60 cached/paginated requests per 5 minutes per IP
});

const chapterReadLimiter = createRateLimiter({
  maxRequests: 60,
  windowMs: 5 * 60 * 1_000, // 60 chapter fetches per 5 minutes per IP
});

const relatedPassagesLimiter = createRateLimiter({
  maxRequests: 30,
  windowMs: 5 * 60 * 1_000, // 30 related-passage lookups per 5 minutes per IP
});

const guidanceAiLimiter = createRateLimiter({
  maxRequests: 12,
  windowMs: 10 * 60 * 1_000, // 12 AI guidance generations per 10 minutes per user
});

const globalAiCircuitLimiter = createRateLimiter({
  maxRequests: 60,
  windowMs: 5 * 60 * 1_000, // 60 uncached AI searches per 5 minutes across all callers
});

const feedbackLimiter = createRateLimiter({
  maxRequests: 5,
  windowMs: 10 * 60 * 1_000, // 5 feedback submissions per 10 minutes per user
});

const prayerWriteLimiter = createRateLimiter({
  maxRequests: 20,
  windowMs: 10 * 60 * 1_000, // 20 new requests/encouragements/connects/notes/reports per 10 minutes per user
});

// One-tap actions ("I prayed", undo, approve, accept). The board shows up to 200 requests, so
// praying through all of it must fit, and it must never use up the limit for messages and reports.
const prayerActionLimiter = createRateLimiter({
  maxRequests: 300,
  windowMs: 10 * 60 * 1_000, // 300 one-tap actions per 10 minutes per user
});

export function checkDiscoverAiBurstLimit(key: string): RateLimitDecision {
  return discoverAiBurstLimiter.check(key);
}

export function checkDiscoverAiLimit(key: string): RateLimitDecision {
  return discoverAiLimiter.check(key);
}

export function checkDiscoverAiHourlyLimit(key: string): RateLimitDecision {
  return discoverAiHourlyLimiter.check(key);
}

export function checkDiscoverAiUserLimit(userId: string): RateLimitDecision {
  return discoverAiUserLimiter.check(`user:${userId}`);
}

export function checkUntrustedDiscoverAiLimit(): RateLimitDecision {
  return untrustedDiscoverAiLimiter.check("untrusted:ai");
}

export function checkDiscoverCachedLimit(key: string): RateLimitDecision {
  return discoverCachedLimiter.check(key);
}

export function checkChapterReadLimit(key: string): RateLimitDecision {
  return chapterReadLimiter.check(key);
}

export function checkRelatedPassagesLimit(key: string): RateLimitDecision {
  return relatedPassagesLimiter.check(key);
}

export function checkGuidanceLimit(userId: string): RateLimitDecision {
  return guidanceAiLimiter.check(`user:${userId}`);
}

export function checkGlobalAiLimit(): RateLimitDecision {
  return globalAiCircuitLimiter.check("global:ai");
}

export function checkFeedbackLimit(userId: string): RateLimitDecision {
  return feedbackLimiter.check(`user:${userId}`);
}

export function checkPrayerWriteLimit(userId: string): RateLimitDecision {
  return prayerWriteLimiter.check(`user:${userId}`);
}

export function checkPrayerActionLimit(userId: string): RateLimitDecision {
  return prayerActionLimiter.check(`user:${userId}`);
}
