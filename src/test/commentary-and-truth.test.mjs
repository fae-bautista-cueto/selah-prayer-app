import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const read = (rel) => fs.readFileSync(path.join(process.cwd(), rel), "utf8");

test("Truth page routes Go deeper to /truth/context and never /truth/$sessionId", () => {
  const src = read("src/routes/truth.tsx");
  assert.match(src, /to:\s*["']\/truth\/context["']/);
  assert.doesNotMatch(src, /to:\s*["']\/truth\/\$sessionId["']/);
  assert.doesNotMatch(src, /generateGuidance/);
});

test("Truth page removes duplicate top-right Bible label and Saved link, and clears emotion on custom input", () => {
  const src = read("src/routes/truth.tsx");
  assert.doesNotMatch(src, /t\.truth\.bibleVersion/);
  assert.doesNotMatch(src, /to=["']\/saved["']/);
  assert.match(src, /if\s*\(\s*emotion\s*&&\s*nextValue\.trim\(\)\.toLowerCase\(\)\s*!==\s*emotion\.toLowerCase\(\)\s*\)/);
});

test("Truth context route and server function strictly use public-domain commentary with no Gemini or Supabase auth", () => {
  const fnSrc = read("src/lib/commentary.functions.ts");
  assert.doesNotMatch(fnSrc, /requireSupabaseAuth/);
  assert.doesNotMatch(fnSrc, /gemini\.server/i);
  assert.match(fnSrc, /fetchPublicDomainCommentaries/);

  const routeSrc = read("src/routes/truth_.context.tsx");
  assert.match(routeSrc, /createFileRoute\(["']\/truth_\/context["']\)/);
  assert.match(routeSrc, /getPassageContext/);
  assert.match(routeSrc, /activeCommentary\.attribution/);
  assert.match(routeSrc, /Read full chapter/i);
});

test("PassageResultCard deduplicates Core passage badge, hides empty/developer note boxes, and hides empty Explore related", () => {
  const src = read("src/components/discover/PassageResultCard.tsx");
  assert.match(src, /subtopicDuplicatesCore/);
  assert.match(src, /hasCommentaryNote/);
  assert.doesNotMatch(src, /t\.truth\.directMatch/);
  assert.doesNotMatch(src, /t\.truth\.aiRelevanceNote/);
  assert.doesNotMatch(src, /t\.truth\.noRelatedFound/);
  assert.match(src, /hasZeroRelated/);
});

test("discover.functions.ts removes developer boilerplate and uses public-domain commentary previews", () => {
  const src = read("src/lib/discover.functions.ts");
  assert.doesNotMatch(src, /retrieved verbatim in/i);
  assert.doesNotMatch(src, /Matched directly from/i);
  assert.match(src, /fetchCommentaryPreview/);
});

test("truth.$sessionId.tsx guards against /truth/undefined and never renders empty scripture quotes", () => {
  const src = read("src/routes/_authenticated/truth.$sessionId.tsx");
  assert.match(src, /isValidSessionId/);
  assert.match(src, /!data\.scripture_text\?\.trim\(\)/);
});

test("commentary.server.ts formatting and preview extraction helpers produce clean attributed text", async () => {
  const {
    formatCommentaryParagraphs,
    extractPreviewSnippet,
    fetchCommentaryPreview,
  } = await import("../lib/commentary.server.ts");

  const paragraphs = formatCommentaryParagraphs("  6. Be careful for nothing.\n\nRejoice in the Lord always.  ");
  assert.equal(paragraphs.length, 2);
  assert.equal(paragraphs[0], "6. Be careful for nothing.");

  const snippet = extractPreviewSnippet("First sentence of commentary. Second sentence explains the promise. Third sentence is longer.", 95);
  assert.ok(snippet && snippet.length > 0 && snippet.length <= 95);
  assert.match(snippet, /First sentence of commentary\./);

  const preview = await fetchCommentaryPreview({
    bookUsfm: "PHP",
    chapter: 4,
    startVerse: 6,
    endVerse: 7,
  });
  assert.ok(preview, "Expected public-domain commentary preview for Philippians 4:6-7");
  assert.match(preview.attribution, /Public Domain/i);
  assert.ok(preview.text.length > 20);
});
