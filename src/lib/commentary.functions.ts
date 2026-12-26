/**
 * Public TanStack Start server function for Verse Context & Public-Domain Commentary.
 *
 * Replaces AI/Gemini-generated context and Supabase auth walls on "Go deeper →"
 * with verbatim surrounding Scripture verses + attributed public-domain Bible
 * commentaries (Jamieson-Fausset-Brown, Matthew Henry, Adam Clarke).
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { PublicDomainCommentaryBlock } from "./commentary.server";

export type SurroundingVerseItem = {
  verse: number;
  text: string;
  isTarget: boolean;
};

export type PassageContextResponse =
  | {
      ok: true;
      reference: string;
      bookUsfm: string;
      bookName: string;
      bookSlug: string;
      chapter: number;
      startVerse: number;
      endVerse: number;
      translation: {
        id: string;
        shortName: string;
        name: string;
        language: string;
      };
      /** Verbatim target verse text joined cleanly (non-empty). */
      passageText: string;
      /** Immediate chapter context (3 verses before through 3 verses after). */
      surroundingVerses: SurroundingVerseItem[];
      totalChapterVerses: number;
      /** Public-domain commentary blocks (empty array if no entry exists for this verse). */
      commentaries: PublicDomainCommentaryBlock[];
    }
  | {
      ok: false;
      errorCode: "INVALID_REF" | "NOT_FOUND" | "RATE_LIMITED" | "UNAVAILABLE";
      errorMessage: string;
    };

export const getPassageContext = createServerFn({ method: "GET" })
  .validator((data: { ref: string; translation?: string }) =>
    z
      .object({
        ref: z.string().trim().min(3, "Missing Bible reference.").max(100),
        translation: z
          .string()
          .trim()
          .regex(/^[a-z0-9_-]{2,32}$/i, "Invalid Bible translation identifier.")
          .default("web"),
      })
      .parse(data),
  )
  .handler(async ({ data }): Promise<PassageContextResponse> => {
    const [{ getRequest }, rateLimit, bible, commentary] = await Promise.all([
      import("@tanstack/react-start/server"),
      import("./rate-limit.server"),
      import("./tuxr-bible.server"),
      import("./commentary.server"),
    ]);

    const gate = rateLimit.checkChapterReadLimit(rateLimit.extractClientIp(getRequest()));
    if (!gate.allowed) {
      return {
        ok: false,
        errorCode: "RATE_LIMITED",
        errorMessage: `Too many requests right now. Please wait about ${gate.retryAfterSeconds} seconds and try again.`,
      };
    }

    const cleanRef = rateLimit.sanitizeSearchInput(data.ref, 100);
    const parsed = bible.parseBibleReference(cleanRef);
    if (!parsed) {
      return {
        ok: false,
        errorCode: "INVALID_REF",
        errorMessage: "We couldn't recognize that Bible verse reference.",
      };
    }

    const requestedTranslation = (data.translation || "web").toLowerCase();

    try {
      // Fetch chapter text in requested translation (falling back to WEB only if the translation ID is unknown)
      let chapterData: Awaited<ReturnType<typeof bible.fetchBibleChapter>>;
      try {
        chapterData = await bible.fetchBibleChapter(
          parsed.book.usfm,
          parsed.chapter,
          requestedTranslation,
        );
      } catch (err) {
        if (err instanceof bible.BibleApiError && err.code === "INVALID_TRANSLATION") {
          chapterData = await bible.fetchBibleChapter(parsed.book.usfm, parsed.chapter, "web");
        } else {
          throw err;
        }
      }

      const commentaries = await commentary.fetchPublicDomainCommentaries({
        bookUsfm: parsed.book.usfm,
        bookName: parsed.book.name,
        chapter: parsed.chapter,
        startVerse: parsed.startVerse,
        endVerse: parsed.endVerse,
      });

      const targetVerses = chapterData.verses.filter(
        (v) => v.verse >= parsed.startVerse && v.verse <= parsed.endVerse,
      );

      if (targetVerses.length === 0) {
        return {
          ok: false,
          errorCode: "NOT_FOUND",
          errorMessage: `Verse ${parsed.book.name} ${parsed.chapter}:${parsed.startVerse} was not found in this translation.`,
        };
      }

      const firstVerse = targetVerses[0].verse;
      const lastVerse = targetVerses[targetVerses.length - 1].verse;
      const verseLabel =
        firstVerse === lastVerse ? `${firstVerse}` : `${firstVerse}-${lastVerse}`;

      const windowStart = Math.max(1, firstVerse - 3);
      const windowEnd = lastVerse + 3;
      const surroundingVerses: SurroundingVerseItem[] = chapterData.verses
        .filter((v) => v.verse >= windowStart && v.verse <= windowEnd)
        .map((v) => ({
          verse: v.verse,
          text: v.text,
          isTarget: v.verse >= firstVerse && v.verse <= lastVerse,
        }));

      return {
        ok: true,
        reference: `${chapterData.book.name} ${parsed.chapter}:${verseLabel}`,
        bookUsfm: parsed.book.usfm,
        bookName: chapterData.book.name,
        bookSlug: parsed.book.slug,
        chapter: parsed.chapter,
        startVerse: firstVerse,
        endVerse: lastVerse,
        translation: {
          id: chapterData.translation.id,
          shortName:
            chapterData.translation.shortName ?? chapterData.translation.id.toUpperCase(),
          name: chapterData.translation.name,
          language: chapterData.translation.language,
        },
        passageText: targetVerses.map((v) => v.text).join(" "),
        surroundingVerses,
        totalChapterVerses: chapterData.verses.length,
        commentaries,
      };
    } catch (err) {
      if (err instanceof bible.BibleApiError) {
        return {
          ok: false,
          errorCode: err.code === "RATE_LIMITED" ? "RATE_LIMITED" : "NOT_FOUND",
          errorMessage: err.message,
        };
      }
      return {
        ok: false,
        errorCode: "UNAVAILABLE",
        errorMessage: "Could not load this passage right now. Please try again in a moment.",
      };
    }
  });
