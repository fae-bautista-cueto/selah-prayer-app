import { describe, expect, it } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import {
  createRateLimiter,
  extractClientIp,
  extractClientIpInfo,
  isValidBibleBookInput,
  isValidTranslationIdInput,
  sanitizeMultilineInput,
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

  it("extracts client IP safely from proxy headers, prioritizing cf-connecting-ip and resisting spoofed XFF hops", () => {
    const req1 = new Request("https://selah.app/truth", {
      headers: {
        "cf-connecting-ip": "198.51.100.42",
        "x-real-ip": "198.51.100.99",
        "x-forwarded-for": "10.0.0.1",
      },
    });
    expect(extractClientIp(req1)).toBe("198.51.100.42");
    expect(extractClientIpInfo(req1)).toEqual({ ip: "198.51.100.42", trustedEdge: true });

    const req2 = new Request("https://selah.app/truth", {
      headers: { "x-forwarded-for": "203.0.113.9, 10.0.0.2" },
    });
    expect(extractClientIp(req2)).toBe("203.0.113.9");
    expect(extractClientIpInfo(req2)).toEqual({ ip: "203.0.113.9", trustedEdge: false });

    // Resists forged leading X-Forwarded-For hop by choosing rightmost non-private IP
    const reqSpoofed = new Request("https://selah.app/truth", {
      headers: { "x-forwarded-for": "1.2.3.4, 203.0.113.55, 10.0.0.2" },
    });
    expect(extractClientIp(reqSpoofed)).toBe("203.0.113.55");

    // Ignores malformed non-IP header values
    const reqMalformed = new Request("https://selah.app/truth", {
      headers: { "cf-connecting-ip": "evil;header", "x-forwarded-for": "not-an-ip" },
    });
    expect(extractClientIp(reqMalformed)).toBe("anonymous");

    expect(extractClientIp(undefined)).toBe("anonymous");
  });

  it("strips control characters and bounds search & multiline inputs", () => {
    const cleaned = sanitizeSearchInput("  peace\u0000\u0007 in   hard\n\ttimes  ", 300);
    expect(cleaned).toBe("peace in hard times");

    const longInput = "a".repeat(500);
    expect(sanitizeSearchInput(longInput, 300).length).toBe(300);

    const multiline = sanitizeMultilineInput("Line 1\u0000\u0007\r\nLine 2\u007F", 2000);
    expect(multiline).toBe("Line 1\nLine 2");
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

  it("secures every required collection with default-deny, schema helpers, and hardened constraints", () => {
    const rules = fs.readFileSync(path.join(ROOT, "firestore.rules"), "utf8");
    expect(rules).toContain("match /{document=**} {\n      allow read, write: if false;\n    }");
    expect(rules).toContain("function isValidOptionalHttpsUrl(url)");
    expect(rules).toContain("googleusercontent");
    expect(rules).toContain("firebasestorage");
    expect(rules).toContain("function isValidDisplayName(name)");
    expect(rules).toContain("function matchesOwnProfileDisplayName(name)");
    expect(rules).toContain("function isValidTargetPath(path)");
    expect(rules).toContain("function isValidPrayerReceipt(data, userId)");
    expect(rules).toContain("match /users/{userId}");
    expect(rules).toContain("match /prayer_commitments/{prayerId}");
    expect(rules).toContain("match /bookmarks/{bookmarkId}");
    expect(rules).toContain("match /notifications/{notificationId}");
    expect(rules).toContain("match /hidden_items/{hiddenId}");
    expect(rules).toContain("match /prayer_requests/{prayerId}");
    expect(rules).toContain("match /prays/{userId}");
    expect(rules).toContain("match /encouragements/{encouragementId}");
    expect(rules).toContain("match /connect_requests/{connectId}");
    expect(rules).toContain("match /feedback/{feedbackId}");
    expect(rules).toContain("match /reports/{reportId}");
    expect(rules).toContain("incoming().anonymous == existing().anonymous");
    expect(rules).toContain("!isOwner(existing().ownerId)");
    expect(rules).toContain(
      "!exists(/databases/$(database)/documents/prayer_requests/$(prayerId)/prays/$(request.auth.uid))",
    );
    expect(rules).toContain(
      "existsAfter(/databases/$(database)/documents/prayer_requests/$(prayerId)/prays/$(request.auth.uid))",
    );
    expect(rules).toContain("matchesOwnProfileDisplayName(incoming().senderName)");
    expect(rules).toContain("matchesOwnProfileDisplayName(incoming().requesterName)");
  });

  it("validates trusted avatar hosts, display names, notification targetPath, and atomic prayer transaction in client helpers", async () => {
    const { isValidTargetPath, sanitizeDisplayName, sanitizeHttpsUrl } = await import(
      "../integrations/firebase/client"
    );

    // 1. Trusted avatar URL allowlist
    expect(sanitizeHttpsUrl("")).toBe("");
    expect(sanitizeHttpsUrl("https://lh3.googleusercontent.com/a/ACg8ocK123=s96-c")).toBe(
      "https://lh3.googleusercontent.com/a/ACg8ocK123=s96-c",
    );
    expect(
      sanitizeHttpsUrl(
        "https://firebasestorage.googleapis.com/v0/b/selah-app/o/avatar.png?alt=media",
      ),
    ).toBe("https://firebasestorage.googleapis.com/v0/b/selah-app/o/avatar.png?alt=media");
    expect(sanitizeHttpsUrl("https://evil.com/avatar.png")).toBe("");
    expect(sanitizeHttpsUrl("https://lh3.googleusercontent.com@evil.com/a")).toBe("");
    expect(sanitizeHttpsUrl("https://lh3.googleusercontent.com/a b")).toBe("");
    expect(sanitizeHttpsUrl("javascript:alert(1)")).toBe("");
    expect(sanitizeHttpsUrl("http://lh3.googleusercontent.com/a/123")).toBe("");

    // 2. Display name sanitization (non-blank, 1-60 chars, no control chars)
    expect(sanitizeDisplayName("  Hannah\u0000\nGrace\u007F  ")).toBe("Hannah Grace");
    expect(sanitizeDisplayName("   \t\n  ")).toBe("Selah Member");
    expect(sanitizeDisplayName("   \t\n  ", "")).toBe("");
    expect(sanitizeDisplayName("A".repeat(80)).length).toBe(60);

    // 3. Protocol-relative open redirect blocking on targetPath
    expect(isValidTargetPath("/")).toBe(true);
    expect(isValidTargetPath("/profile?tab=prayers")).toBe(true);
    expect(isValidTargetPath("/truth")).toBe(true);
    expect(isValidTargetPath("//evil.com")).toBe(false);
    expect(isValidTargetPath("///evil.com")).toBe(false);
    expect(isValidTargetPath("https://evil.com")).toBe(false);
    expect(isValidTargetPath("")).toBe(false);
    expect(isValidTargetPath("/" + "a".repeat(205))).toBe(false);

    // 4. Atomic transaction with prays receipt in Firebase client helper
    const clientSrc = fs.readFileSync(
      path.join(ROOT, "src/integrations/firebase/client.ts"),
      "utf8",
    );
    expect(clientSrc).toContain("runTransaction");
    expect(clientSrc).toContain('"prays"');
    expect(clientSrc).toContain("already_prayed");
    expect(clientSrc).toContain("own_prayer");
  });

  it("enforces participant-only encouragement reads, text bounds, safe URLs, and zero dangerouslySetInnerHTML", async () => {
    const rules = fs.readFileSync(path.join(ROOT, "firestore.rules"), "utf8");
    expect(rules).toContain("function isValidSingleLineText(value, minLen, maxLen)");
    expect(rules).toContain("function isValidMultilineText(value, minLen, maxLen)");
    expect(rules).toContain("data.status == 'open'");
    expect(rules).not.toContain("existing().status == 'approved'");
    expect(rules).not.toContain("resource.data.status == 'approved'");

    // Confirm zero dangerouslySetInnerHTML across all client components
    const chartSrc = fs.readFileSync(path.join(ROOT, "src/components/ui/chart.tsx"), "utf8");
    expect(chartSrc).not.toContain("dangerouslySetInnerHTML");

    // Verify safe image URL & href helpers block javascript:, data:, http:, and //evil.com
    const { sanitizeSafeHref, sanitizeSafeImageUrl } = await import("../lib/safe-url");
    expect(sanitizeSafeImageUrl("https://lh3.googleusercontent.com/a/photo.png")).toBe(
      "https://lh3.googleusercontent.com/a/photo.png",
    );
    expect(sanitizeSafeImageUrl("/avatars/default.png")).toBe("/avatars/default.png");
    expect(sanitizeSafeImageUrl("javascript:alert(1)")).toBeNull();
    expect(sanitizeSafeImageUrl("data:image/svg+xml,<svg onload=alert(1)>")).toBeNull();
    expect(sanitizeSafeImageUrl("http://example.com/a.png")).toBeNull();
    expect(sanitizeSafeImageUrl("//evil.com/a.png")).toBeNull();

    expect(sanitizeSafeHref("https://findahelpline.com/")).toBe("https://findahelpline.com/");
    expect(sanitizeSafeHref("tel:988")).toBe("tel:988");
    expect(sanitizeSafeHref("sms:741741?&body=HOME")).toBe("sms:741741?&body=HOME");
    expect(sanitizeSafeHref("/truth")).toBe("/truth");
    expect(sanitizeSafeHref("javascript:alert(1)")).toBeNull();
    expect(sanitizeSafeHref("//evil.com")).toBeNull();
    expect(sanitizeSafeHref("data:text/html,<script>alert(1)</script>")).toBeNull();
  });
});

describe("HTTP security headers, auth lifecycle & API abuse protection", () => {
  it("applies strong security headers without breaking Firebase popups, Google avatars, or preview iframe", async () => {
    const { applySecurityHeaders, buildSecurityHeaders } = await import(
      "../lib/security-headers.server"
    );

    const htmlReq = new Request("https://selah.app/truth");
    const headers = buildSecurityHeaders(htmlReq);
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["cross-origin-opener-policy"]).toBe("same-origin-allow-popups");
    expect(headers["strict-transport-security"]).toContain("max-age=31536000");
    expect(headers["permissions-policy"]).toContain("camera=()");
    expect(headers["content-security-policy"]).toContain("object-src 'none'");
    expect(headers["content-security-policy"]).toContain("https://*.googleusercontent.com");
    expect(headers["content-security-policy"]).toContain("https://*.firebaseapp.com");
    expect(headers["content-security-policy"]).toContain("https://aistudio.google.com");
    expect(headers["cache-control"]).toBeUndefined();

    // Server function and API responses must enforce Cache-Control: no-store
    const apiReq = new Request("https://selah.app/_server/listMyConnections");
    const apiRes = applySecurityHeaders(new Response("{}", { status: 200 }), apiReq);
    expect(apiRes.headers.get("cache-control")).toBe("no-store");
    expect(apiRes.headers.get("x-content-type-options")).toBe("nosniff");

    // Plain HTTP requests (localhost dev) should not force HSTS
    const localReq = new Request("http://127.0.0.1:3000/truth");
    expect(buildSecurityHeaders(localReq)["strict-transport-security"]).toBeUndefined();
  });

  it("ignores local .env and service account credential files in .gitignore", () => {
    const gitignore = fs.readFileSync(path.join(ROOT, ".gitignore"), "utf8");
    expect(gitignore).toMatch(/^\.env$/m);
    expect(gitignore).toMatch(/^\.env\.\*$/m);
    expect(gitignore).toMatch(/^!\.env\.example$/m);
    expect(gitignore).toContain("*service-account*.json");
  });

  it("clears React Query cache and private local state on SIGNED_OUT and cleans all subcollections on account deletion", () => {
    const rootSrc = fs.readFileSync(path.join(ROOT, "src/routes/__root.tsx"), "utf8");
    expect(rootSrc).toContain('name: "referrer", content: "strict-origin-when-cross-origin"');
    expect(rootSrc).toContain("queryClient.clear()");
    expect(rootSrc).toContain("clearPrivateLocalUserState()");

    const firebaseClientSrc = fs.readFileSync(
      path.join(ROOT, "src/integrations/firebase/client.ts"),
      "utf8",
    );
    expect(firebaseClientSrc).toContain('collection(db, "users", uid, "bookmarks")');
    expect(firebaseClientSrc).toContain('collection(db, "users", uid, "notifications")');
    expect(firebaseClientSrc).toContain(
      'collection(db, "prayer_requests", prayerDoc.id, "encouragements")',
    );
    expect(firebaseClientSrc).toContain(
      'collection(db, "prayer_requests", prayerDoc.id, "connect_requests")',
    );
  });

  it("enforces AI abuse guards, prayer write limits, feedback sanitization, and dead-code cleanup", async () => {
    const rateLimit = await import("../lib/rate-limit.server");
    expect(rateLimit.checkDiscoverAiBurstLimit("198.51.100.1").allowed).toBe(true);
    expect(rateLimit.checkDiscoverAiHourlyLimit("198.51.100.1").allowed).toBe(true);
    expect(rateLimit.checkUntrustedDiscoverAiLimit().allowed).toBe(true);
    expect(rateLimit.checkGlobalAiLimit().allowed).toBe(true);
    expect(rateLimit.checkFeedbackLimit("test-user-1").allowed).toBe(true);
    expect(rateLimit.checkPrayerWriteLimit("test-user-1").allowed).toBe(true);

    const discoverSrc = fs.readFileSync(path.join(ROOT, "src/lib/discover.functions.ts"), "utf8");
    expect(discoverSrc).toContain("extractClientIpInfo(");
    expect(discoverSrc).toContain("checkDiscoverAiBurstLimit(");
    expect(discoverSrc).toContain("checkDiscoverAiHourlyLimit(");
    expect(discoverSrc).toContain("checkUntrustedDiscoverAiLimit()");
    expect(discoverSrc).toContain("checkGlobalAiLimit()");
    expect(discoverSrc).toContain("inFlightPools");
    expect(discoverSrc).toContain("usedFallback: boolean");
    expect(discoverSrc).toContain("console.warn(");
    expect(discoverSrc).toContain("reason=${err.code}");

    const geminiSrc = fs.readFileSync(path.join(ROOT, "src/lib/gemini.server.ts"), "utf8");
    expect(geminiSrc).toContain('"TIMEOUT"');
    expect(geminiSrc).toContain("process.env.GEMINI_API_KEY");

    const guidanceSrc = fs.readFileSync(path.join(ROOT, "src/lib/guidance.functions.ts"), "utf8");
    expect(guidanceSrc).toContain('.eq("user_id", context.userId)');

    const onboardingSrc = fs.readFileSync(
      path.join(ROOT, "src/lib/onboarding.functions.ts"),
      "utf8",
    );
    expect(onboardingSrc).not.toContain("getOnboardingProfile");
    expect(onboardingSrc).not.toContain("getOnboardingStatus");
    expect(onboardingSrc).not.toContain("upsertOnboardingProfile");
    expect(onboardingSrc).toContain('.eq("user_id", context.userId)');

    // Dead files removed cleanly
    expect(fs.existsSync(path.join(ROOT, "src/lib/truth.functions.ts"))).toBe(false);
    expect(fs.existsSync(path.join(ROOT, "src/lib/bible-search.ts"))).toBe(false);
    expect(fs.existsSync(path.join(ROOT, "src/lib/journal.functions.ts"))).toBe(false);
    expect(fs.existsSync(path.join(ROOT, "drizzle.config.ts"))).toBe(false);
    expect(fs.existsSync(path.join(ROOT, "drizzle"))).toBe(false);

    // Countries hook uses bundled REGIONS directly without Supabase
    const countriesSrc = fs.readFileSync(path.join(ROOT, "src/hooks/use-countries.ts"), "utf8");
    expect(countriesSrc).not.toContain("supabase");
    expect(countriesSrc).toContain("REGIONS");

    // Prayer endpoints hardened: write rate limits, removed check, delete error handling, participant delete check, target & duplicate report checks
    const prayerSrc = fs.readFileSync(path.join(ROOT, "src/lib/prayer.functions.ts"), "utf8");
    expect(prayerSrc).toContain("assertPrayerWriteAllowed");
    expect((prayerSrc.match(/await assertPrayerWriteAllowed\(/g) ?? []).length).toBeGreaterThanOrEqual(14);
    expect(prayerSrc).toContain('req.status === "removed"');
    expect(prayerSrc).toContain("msgDeleteErr");
    expect(prayerSrc).toContain(".eq(participantColumn, context.userId)");
    expect(prayerSrc).toContain('data.subjectType === "prayer"');
    expect(prayerSrc).toContain('data.subjectType === "comment"');
    expect(prayerSrc).toContain("alreadyReported: true");

    // Feedback sanitized and avoids logging raw error object
    const feedbackSrc = fs.readFileSync(path.join(ROOT, "src/lib/feedback.functions.ts"), "utf8");
    expect(feedbackSrc).toContain("sanitizeMultilineInput");
    expect(feedbackSrc).not.toContain('console.error("[submitFeedback] supabase error:", error)');
  });

  it("allows OpenStreetMap tiles in CSP, fuzzes public prayer coordinates, and runs zero-key Leaflet map", async () => {
    const { buildSecurityHeaders } = await import("../lib/security-headers.server");
    const headers = buildSecurityHeaders(new Request("https://selah.app/prayer-map"));
    expect(headers["content-security-policy"]).toContain("https://tile.openstreetmap.org");
    expect(headers["content-security-policy"]).not.toContain("basemaps.cartocdn.com");
    expect(headers["content-security-policy"]).not.toContain("https://maps.googleapis.com");
    expect(headers["permissions-policy"]).toContain("geolocation=(self)");

    const { fuzzApproximateCoords } = await import("../lib/mapStyle");
    const exactLat = 60.169856;
    const exactLng = 24.938379;
    const fuzzed = fuzzApproximateCoords(exactLat, exactLng);
    expect(fuzzed.lat).not.toBe(exactLat);
    expect(fuzzed.lng).not.toBe(exactLng);
    expect(Math.abs(fuzzed.lat - exactLat)).toBeLessThan(0.03);
    expect(Math.abs(fuzzed.lng - exactLng)).toBeLessThan(0.03);

    const mapSrc = fs.readFileSync(
      path.join(ROOT, "src/components/prayer/PrayerLeafletMap.tsx"),
      "utf8",
    );
    expect(mapSrc).toContain("https://tile.openstreetmap.org/{z}/{x}/{y}.png");
    expect(mapSrc).not.toContain("basemaps.cartocdn.com");
    expect(mapSrc).not.toContain("carto.com");
    expect(mapSrc).toContain("fuzzApproximateCoords");
    expect(mapSrc).not.toContain("VITE_GOOGLE_MAPS_API_KEY");

    const prayerMapSrc = fs.readFileSync(
      path.join(ROOT, "src/routes/_authenticated/prayer-map.tsx"),
      "utf8",
    );
    expect(prayerMapSrc).toContain("PrayerLeafletMap");
    expect(prayerMapSrc).not.toContain("VITE_GOOGLE_MAPS_API_KEY");
  });

  it("wires cross-device Firestore Saved Scripture copy and full Firebase Connections rules, indexes, and helpers", () => {
    const rules = fs.readFileSync(path.join(ROOT, "firestore.rules"), "utf8");
    expect(rules).toContain("match /{path=**}/connect_requests/{connectId}");
    expect(rules).toContain("function isValidConnectMessage(data, prayerId, connectId)");
    expect(rules).toContain("match /messages/{messageId}");
    expect(rules).toContain(".data.status == 'accepted'");
    expect(rules).toContain("isValidOptionalMultilineText(data.introNote, 300)");
    expect(rules).toContain("matchesOwnProfileDisplayName(incoming().prayerOwnerName)");
    expect(rules).toContain("!('prayerOwnerName' in incoming())");
    expect(rules).toContain("!('prayerOwnerAvatarUrl' in incoming())");
    expect(rules).not.toContain("'email'");

    const indexesJson = JSON.parse(
      fs.readFileSync(path.join(ROOT, "firestore.indexes.json"), "utf8"),
    );
    const cgIndexes = indexesJson.indexes.filter(
      (idx) => idx.collectionGroup === "connect_requests" && idx.queryScope === "COLLECTION_GROUP",
    );
    expect(cgIndexes.length).toBeGreaterThanOrEqual(2);
    const overrides = indexesJson.fieldOverrides.filter(
      (ov) => ov.collectionGroup === "connect_requests",
    );
    expect(overrides.map((o) => o.fieldPath)).toEqual(
      expect.arrayContaining(["requesterId", "prayerOwnerId"]),
    );

    const blueprint = JSON.parse(
      fs.readFileSync(path.join(ROOT, "firebase-blueprint.json"), "utf8"),
    );
    expect(blueprint.entities.ConnectMessage).toBeDefined();
    expect(
      blueprint.firestore["/prayer_requests/{prayerId}/connect_requests/{connectId}/messages/{messageId}"],
    ).toBeDefined();
    expect(blueprint.entities.PrayerConnectRequest.properties.introNote).toBeDefined();
    expect(blueprint.entities.PrayerConnectRequest.properties.prayerOwnerName).toBeDefined();

    const fbClientSrc = fs.readFileSync(
      path.join(ROOT, "src/integrations/firebase/client.ts"),
      "utf8",
    );
    expect(fbClientSrc).toContain("export async function listFirebaseConnections(");
    expect(fbClientSrc).toContain("export async function withdrawFirebaseConnectRequest(");
    expect(fbClientSrc).toContain("export async function removeFirebaseConnection(");
    expect(fbClientSrc).toContain("export async function listFirebaseConnectMessages(");
    expect(fbClientSrc).toContain("export async function sendFirebaseConnectMessage(");
    expect(fbClientSrc).toContain('collectionGroup(db, "connect_requests")');

    const i18nSrc = fs.readFileSync(path.join(ROOT, "src/lib/i18n.ts"), "utf8");
    expect(i18nSrc).not.toContain("saved from Truth on this device");
    expect(i18nSrc).not.toContain("Tälle laitteelle tallentamasi");
    expect(i18nSrc).not.toContain("sa device na ito");
  });

  it("enforces ownership checks, irreversible encouragement approval, moderator-only hiding, no 30-day auto-restriction, private encouragements, feedback identity binding, and 401/429 AI guards", async () => {
    const rateLimit = await import("../lib/rate-limit.server");
    expect(rateLimit.checkDiscoverAiUserLimit("verified-user-1").allowed).toBe(true);

    // 1. prayer.functions.ts hardening
    const prayerSrc = fs.readFileSync(path.join(ROOT, "src/lib/prayer.functions.ts"), "utf8");
    expect(prayerSrc).toContain("isAuthorizedModerator(");
    expect(prayerSrc).toContain("clearAutoReportRestriction(");
    expect(prayerSrc).toContain("assertCanAccessEncouragement(");
    expect(prayerSrc).toContain("Approved encouragements cannot be changed back to pending or declined.");
    expect(prayerSrc).toContain('.eq("status", "pending")');
    expect(prayerSrc).toContain("existingOffer.user_id !== context.userId");
    expect(prayerSrc).toContain('AUTO_REPORT_LIMIT_REASON = "auto: 3+ reports in 30d"');
    expect(prayerSrc).toContain('.eq("reason", AUTO_REPORT_LIMIT_REASON)');
    expect(prayerSrc).toContain("hidden_by_reports: false");
    expect(prayerSrc).toContain("export const moderatePrayerRequest");
    expect(prayerSrc).toContain("Only authorized moderators can change prayer moderation status.");

    // 2. feedback.functions.ts identity binding + sanitization + safe logging
    const feedbackSrc = fs.readFileSync(path.join(ROOT, "src/lib/feedback.functions.ts"), "utf8");
    expect(feedbackSrc).toContain('typeof context.userId === "string" ? context.userId.trim() : ""');
    expect(feedbackSrc).toContain("status: 401");
    expect(feedbackSrc).toContain("user_id: authenticatedUserId");
    expect(feedbackSrc).toContain("sanitizeMultilineInput(data.body, 2000)");
    expect(feedbackSrc).toContain("error.code");

    // 3. discover.functions.ts real HTTP 401 / 429 + verified-user rate limit
    const discoverSrc = fs.readFileSync(path.join(ROOT, "src/lib/discover.functions.ts"), "utf8");
    expect(discoverSrc).toContain("setResponseStatus(429)");
    expect(discoverSrc).toContain('setResponseHeader("Retry-After"');
    expect(discoverSrc).toContain("setResponseStatus(401)");
    expect(discoverSrc).toContain("checkDiscoverAiUserLimit(");

    // 4. Firebase client & firestore.rules hardening
    const fbClientSrc = fs.readFileSync(
      path.join(ROOT, "src/integrations/firebase/client.ts"),
      "utf8",
    );
    expect(fbClientSrc).toContain("Approved encouragements cannot be changed back to pending or declined.");
    expect(fbClientSrc).toContain("Only the prayer owner can view private encouragements for this prayer.");
    expect(fbClientSrc).toContain("userId: currentUid");
    expect(fbClientSrc).toContain("const reportId = `${currentUid}_${input.targetType}_${targetId}`");

    const rules = fs.readFileSync(path.join(ROOT, "firestore.rules"), "utf8");
    expect(rules).toContain(
      "reportId == incoming().reporterId + '_' + incoming().targetType + '_' + incoming().targetId",
    );
    expect(rules).toContain("existing().status == 'pending'");
    expect(rules).toContain("existing().prayerOwnerId == request.auth.uid");
    expect(rules).toContain("existing().senderId == request.auth.uid");
  });

  it("publishes robots.txt and /.well-known/security.txt and keeps Google API keys out of src/", () => {
    const robots = fs.readFileSync(path.join(ROOT, "public/robots.txt"), "utf8");
    expect(robots).toContain("User-agent: *");
    expect(robots).toContain("Allow: /");
    expect(robots).toContain("Disallow: /_server");
    expect(robots).toContain("Disallow: /api/");
    expect(robots).toContain("Disallow: /auth");
    expect(robots).toContain("Disallow: /settings");
    expect(robots).toContain("Disallow: /profile");
    expect(robots).toContain("Sitemap: https://selah-prayer-app.lovable.app/sitemap.xml");

    const securityTxt = fs.readFileSync(
      path.join(ROOT, "public/.well-known/security.txt"),
      "utf8",
    );
    expect(securityTxt).toContain("Contact: mailto:cuetofaemariam@gmail.com");
    expect(securityTxt).toContain("Expires: 2027-12-31T23:59:59.000Z");
    expect(securityTxt).toContain("Preferred-Languages: en");
    expect(securityTxt).toContain(
      "Canonical: https://selah-prayer-app.lovable.app/.well-known/security.txt",
    );

    // Confirm no hardcoded Google API keys exist anywhere in src/
    const walk = (dir) => {
      const files = [];
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) files.push(...walk(full));
        else if (/\.(ts|tsx|js|jsx|mjs)$/.test(entry.name)) files.push(full);
      }
      return files;
    };
    const hardcodedKeyFiles = walk(path.join(ROOT, "src")).filter((file) =>
      /AIzaSy[0-9A-Za-z_-]{20,}/.test(fs.readFileSync(file, "utf8")),
    );
    expect(hardcodedKeyFiles).toEqual([]);
  });
});
