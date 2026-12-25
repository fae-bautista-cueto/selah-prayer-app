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

/**
 * Extracts a normalized client identifier from standard reverse-proxy headers.
 * Prefers Cloudflare / trusted proxy headers, falling back to first X-Forwarded-For hop.
 */
export function extractClientIp(request?: Request | null): string {
  if (!request?.headers) return "anonymous";
  const cfIp = request.headers.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp.slice(0, 64);

  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp.slice(0, 64);

  const xff = request.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }

  return "anonymous";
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

/** Strict allowlist for Bible translation identifiers (e.g. "web", "eng_bsb", "fin-wp"). */
export function isValidTranslationIdInput(value: string): boolean {
  return /^[a-z0-9_-]{2,32}$/i.test(value.trim());
}

/** Strict allowlist for Bible book names/slugs to prevent path injection into upstream APIs. */
export function isValidBibleBookInput(value: string): boolean {
  return /^[1-3]?\s?[a-zA-Z][a-zA-Z0-9\s'-]{0,58}$/.test(value.trim());
}

// Endpoint-scoped server rate limiters
const discoverAiLimiter = createRateLimiter({
  maxRequests: 15,
  windowMs: 5 * 60 * 1_000, // 15 uncached AI searches per 5 minutes per IP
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

const truthSearchLimiter = createRateLimiter({
  maxRequests: 30,
  windowMs: 5 * 60 * 1_000, // 30 local truth searches per 5 minutes per user
});

const globalAiCircuitLimiter = createRateLimiter({
  maxRequests: 120,
  windowMs: 5 * 60 * 1_000, // 120 uncached AI calls per 5 minutes across all callers
});

const feedbackLimiter = createRateLimiter({
  maxRequests: 5,
  windowMs: 10 * 60 * 1_000, // 5 feedback submissions per 10 minutes per user
});

const prayerWriteLimiter = createRateLimiter({
  maxRequests: 20,
  windowMs: 10 * 60 * 1_000, // 20 prayer/encouragement/connect/report writes per 10 minutes per user
});

export function checkDiscoverAiLimit(key: string): RateLimitDecision {
  return discoverAiLimiter.check(key);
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

export function checkTruthSearchLimit(userId: string): RateLimitDecision {
  return truthSearchLimiter.check(`user:${userId}`);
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
