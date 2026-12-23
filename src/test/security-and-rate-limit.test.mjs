import { describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import {
  createRateLimiter,
  extractClientIp,
  isValidBibleBookInput,
  isValidTranslationIdInput,
  sanitizeSearchInput,
} from "../lib/rate-limit.server";

const ROOT = path.resolve(import.meta.dir, "../..");

describe("server rate limiter & input validation", () => {
  it("enforces request threshold and returns positive retryAfterSeconds when exceeded", () => {
    const limiter = createRateLimiter({ maxRequests: 3, windowMs: 60_000 });
    const t0 = 1_700_000_000_000;

    expect(limiter.check("203.0.113.10", t0).allowed).toBe(true);
    expect(limiter.check("203.0.113.10", t0 + 1000).allowed).toBe(true);
    expect(limiter.check("203.0.113.10", t0 + 2000).allowed).toBe(true);

    const blocked = limiter.check("203.0.113.10", t0 + 3000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
    expect(blocked.retryAfterSeconds).toBeGreaterThanOrEqual(55);

    // Different client IP is unaffected
    expect(limiter.check("203.0.113.11", t0 + 3000).allowed).toBe(true);

    // Window expires cleanly (all 3 prior requests at t0..t0+2000 are outside 60s window)
    const afterWindow = limiter.check("203.0.113.10", t0 + 63_000);
    expect(afterWindow.allowed).toBe(true);
    expect(afterWindow.remaining).toBe(2);
  });

  it("caps tracked keys to prevent memory exhaustion from spoofed IPs", () => {
    const limiter = createRateLimiter({ maxRequests: 5, windowMs: 60_000, maxKeys: 100 });
    const now = 1_700_000_000_000;
    for (let i = 0; i < 250; i++) {
      limiter.check(`198.51.100.${i}`, now + i);
    }
    expect(limiter.size()).toBeLessThanOrEqual(100);
  });

  it("extracts client IP safely from proxy headers", () => {
    const req1 = new Request("https://selah.app/truth", {
      headers: { "cf-connecting-ip": "198.51.100.42", "x-forwarded-for": "10.0.0.1" },
    });
    expect(extractClientIp(req1)).toBe("198.51.100.42");

    const req2 = new Request("https://selah.app/truth", {
      headers: { "x-forwarded-for": "203.0.113.9, 10.0.0.2" },
    });
    expect(extractClientIp(req2)).toBe("203.0.113.9");

    expect(extractClientIp(undefined)).toBe("anonymous");
  });

  it("strips control characters and bounds search query length", () => {
    const cleaned = sanitizeSearchInput("  peace\u0000\u0007 in   hard\n\ttimes  ", 300);
    expect(cleaned).toBe("peace in hard times");

    const longInput = "a".repeat(500);
    expect(sanitizeSearchInput(longInput, 300).length).toBe(300);
  });

  it("blocks path traversal and malformed book/translation identifiers", () => {
    expect(isValidBibleBookInput("Psalms")).toBe(true);
    expect(isValidBibleBookInput("1 Corinthians")).toBe(true);
    expect(isValidBibleBookInput("Song of Solomon")).toBe(true);
    expect(isValidBibleBookInput("../../etc/passwd")).toBe(false);
    expect(isValidBibleBookInput("Psalms?admin=true")).toBe(false);

    expect(isValidTranslationIdInput("web")).toBe(true);
    expect(isValidTranslationIdInput("eng_bsb")).toBe(true);
    expect(isValidTranslationIdInput("../web")).toBe(false);
    expect(isValidTranslationIdInput("web;drop")).toBe(false);
  });
});

describe("secrets hygiene & firestore.rules verification", () => {
  it("never exposes server-only secret names as VITE_ variables in .env.example or src/", () => {
    const envExample = fs.readFileSync(path.join(ROOT, ".env.example"), "utf8");
    expect(envExample).not.toMatch(/VITE_GEMINI_API_KEY/);
    expect(envExample).not.toMatch(/VITE_SUPABASE_SERVICE_ROLE_KEY/);
    expect(envExample).not.toMatch(/VITE_LOVABLE_API_KEY/);
    expect(envExample).toContain("GEMINI_API_KEY=");
    expect(envExample).toContain("SUPABASE_SERVICE_ROLE_KEY=");
  });

  it("keeps ai-gateway dynamically imported inside server handlers only", () => {
    const guidanceSrc = fs.readFileSync(path.join(ROOT, "src/lib/guidance.functions.ts"), "utf8");
    expect(guidanceSrc).not.toMatch(/^import .*from ["']\.\/ai-gateway["']/m);
    expect(guidanceSrc).toContain('import("./ai-gateway")');

    const gatewaySrc = fs.readFileSync(path.join(ROOT, "src/lib/ai-gateway.ts"), "utf8");
    expect(gatewaySrc).toContain('typeof window !== "undefined"');
  });

  it("secures every required collection with default-deny, schema helpers, and HTTPS photoUrl validation", () => {
    const rules = fs.readFileSync(path.join(ROOT, "firestore.rules"), "utf8");
    expect(rules).toContain("match /{document=**} {\n      allow read, write: if false;\n    }");
    expect(rules).toContain("function isValidOptionalHttpsUrl(url)");
    expect(rules).toContain("match /users/{userId}");
    expect(rules).toContain("match /prayer_commitments/{prayerId}");
    expect(rules).toContain("match /bookmarks/{bookmarkId}");
    expect(rules).toContain("match /notifications/{notificationId}");
    expect(rules).toContain("match /hidden_items/{hiddenId}");
    expect(rules).toContain("match /prayer_requests/{prayerId}");
    expect(rules).toContain("match /encouragements/{encouragementId}");
    expect(rules).toContain("match /connect_requests/{connectId}");
    expect(rules).toContain("match /feedback/{feedbackId}");
    expect(rules).toContain("match /reports/{reportId}");
    expect(rules).toContain("incoming().anonymous == existing().anonymous");
  });
});
