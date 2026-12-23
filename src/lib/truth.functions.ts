import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { z } from "zod";
import { searchLocalBible } from "@/lib/bible-search";

export type Verse = {
  id: string;
  reference: string;
  text: string;
  book_category: string;
  tags: string[];
  why_applies: string | null;
};

const EMOTION_TO_TAG: Record<string, string> = {
  Anxiety: "anxiety",
  Fear: "fear",
  Grief: "grief",
  Anger: "anger",
  Lust: "lust",
  Confusion: "confusion",
  Doubt: "doubt",
  Loneliness: "loneliness",
  Temptation: "temptation",
  Loss: "loss",
  Burnout: "burnout",
  "Relationship struggle": "relationship",
};

export const searchTruth = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((data: { query?: string; emotion?: string }) =>
    z.object({
      query: z.string().trim().max(500).optional(),
      emotion: z.string().max(64).optional(),
    }).parse(data),
  )
  .handler(async ({ data, context }) => {
    const { checkTruthSearchLimit, sanitizeSearchInput } = await import("./rate-limit.server");
    const gate = checkTruthSearchLimit(context.userId);
    if (!gate.allowed) {
      throw new Error(
        `Too many searches in a short time. Please wait about ${gate.retryAfterSeconds} seconds and try again.`,
      );
    }

    const cleanQuery = data.query ? sanitizeSearchInput(data.query, 300) : undefined;
    const tag =
      (data.emotion && EMOTION_TO_TAG[data.emotion]) ??
      (data.emotion && data.emotion.toLowerCase()) ??
      undefined;

    let q = context.supabase.from("verses").select("*");
    if (tag) q = q.contains("tags", [tag]);

    const { data: rows, error } = await q.limit(50);
    if (error) {
      console.error("[searchTruth] database error:", error.message);
      throw new Error("Couldn't search Scripture right now. Please try again.");
    }

    let matches = (rows ?? []) as Verse[];

    // Free-text relevance: simple substring scoring on text + reference
    if (cleanQuery && cleanQuery.length > 1) {
      const needle = cleanQuery.toLowerCase();
      // If no tag filter, also try to infer a tag from the query keywords
      if (!tag) {
        for (const [kw, t] of Object.entries(EMOTION_TO_TAG)) {
          if (needle.includes(kw.toLowerCase())) {
            matches = matches.filter((v) => v.tags.includes(t));
            break;
          }
        }
      }
      matches = matches
        .map((v) => ({
          v,
          score:
            (v.text.toLowerCase().includes(needle) ? 2 : 0) +
            (v.reference.toLowerCase().includes(needle) ? 1 : 0),
        }))
        .sort((a, b) => b.score - a.score)
        .map((x) => x.v);
    }

    // Diversity: prefer one from each category (psalm, proverb, gospel, epistle, prophet, ot-history)
    const seen = new Set<string>();
    const diverse: Verse[] = [];
    for (const v of matches) {
      if (!seen.has(v.book_category)) {
        diverse.push(v);
        seen.add(v.book_category);
      }
      if (diverse.length >= 5) break;
    }
    // Fill remaining
    for (const v of matches) {
      if (diverse.length >= 5) break;
      if (!diverse.includes(v)) diverse.push(v);
    }

    // Top up from the local WEB Bible when the curated set is thin.
    if (diverse.length < 5) {
      const extra = await searchLocalBible(context.supabase, {
        query: data.query,
        tag: tag ?? null,
        limit: 5 - diverse.length,
      });
      const have = new Set(diverse.map((v) => v.reference));
      for (const v of extra) {
        if (!have.has(v.reference)) diverse.push(v as Verse);
      }
    }

    return { items: diverse.slice(0, 5) };
  });
