import { useEffect, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Bookmark, Sparkles } from "lucide-react";
import { useAppLanguage } from "@/hooks/use-app-language";
import {
  getBibleTranslations,
  type DiscoverTranslation,
} from "@/lib/discover.functions";
import {
  readPreferredTranslation,
  useDiscoverBookmarks,
  writePreferredTranslation,
} from "@/lib/discover-bookmarks";
import { SavedBookmarksList } from "@/components/discover/SavedBookmarksList";
import {
  ChapterReaderDrawer,
  type ChapterReaderTarget,
} from "@/components/discover/ChapterReaderDrawer";

export const Route = createFileRoute("/saved")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Saved — Selah Guided Way" },
      {
        name: "description",
        content: "Scripture passages you've bookmarked to return to.",
      },
    ],
  }),
  component: SavedPage,
});

function SavedPage() {
  const { t } = useAppLanguage();
  const { bookmarks, hydrated } = useDiscoverBookmarks();
  const [translations, setTranslations] = useState<DiscoverTranslation[]>([]);
  const [selectedTranslation, setSelectedTranslation] = useState<string>("web");
  const [chapterTarget, setChapterTarget] = useState<ChapterReaderTarget | null>(null);

  useEffect(() => {
    const savedPref = readPreferredTranslation();
    if (savedPref) setSelectedTranslation(savedPref);

    let cancelled = false;
    void getBibleTranslations()
      .then((res) => {
        if (cancelled || !res.ok) return;
        setTranslations(res.translations);
        const pref = readPreferredTranslation();
        const matched = pref
          ? res.translations.find((tr) => tr.id.toLowerCase() === pref)
          : undefined;
        setSelectedTranslation(matched ? matched.id : res.defaultTranslation);
      })
      .catch(() => {
        // Offline or unreachable — ChapterReaderDrawer still opens cached chapters cleanly.
      });

    return () => {
      cancelled = true;
    };
  }, []);

  function handleTranslationChange(nextTranslationId: string) {
    setSelectedTranslation(nextTranslationId);
    writePreferredTranslation(nextTranslationId);
  }

  const count = hydrated ? bookmarks.length : 0;

  return (
    <div className="min-h-screen bg-gradient-hero">
      <div className="mx-auto max-w-4xl px-4 pb-10 pt-5 sm:px-6 sm:pt-8 md:pb-20 md:pt-12 lg:px-8 animate-fade-in">
        {/* Top utility bar matching Truth page rhythm */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="inline-flex w-fit items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.16em] text-truth">
            <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
            {t.saved.eyebrow}
          </p>

          {count > 0 && (
            <Link
              to="/truth"
              className="inline-flex min-h-10 items-center gap-1.5 whitespace-nowrap rounded-full border border-border/80 bg-card/85 px-4 py-2 text-xs font-medium text-foreground shadow-2xs transition hover:border-primary/40 hover:bg-secondary/60"
            >
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
              <span>{t.saved.findTruthCta}</span>
            </Link>
          )}
        </div>

        {/* Page header */}
        <header className="mt-6 space-y-2 sm:mt-8">
          <h1 className="text-2xl font-semibold tracking-tight text-balance sm:text-[28px] md:text-[32px] md:leading-[1.18]">
            {t.saved.heading}
          </h1>
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground text-pretty">
            {t.saved.subtitle}
          </p>
          {count > 0 && (
            <p className="pt-1 text-xs text-muted-foreground tabular-nums">
              <span className="font-medium text-foreground">
                {count} {count === 1 ? t.truth.passageOne : t.truth.passageMany}
              </span>
              <span className="mx-1.5" aria-hidden="true">
                ·
              </span>
              <span>{t.saved.deviceNote}</span>
            </p>
          )}
        </header>

        {/* Bookmarked passages list (2-col grid on desktop, single column on mobile) */}
        <section className="mt-8" aria-label={t.saved.eyebrow}>
          <SavedBookmarksList
            layout="grid"
            onOpenChapter={setChapterTarget}
          />
        </section>
      </div>

      {/* Full Chapter Reader Dialog */}
      <ChapterReaderDrawer
        target={chapterTarget}
        translationId={chapterTarget?.translationId ?? selectedTranslation}
        translations={translations}
        onClose={() => setChapterTarget(null)}
        onTranslationChange={handleTranslationChange}
        backLabel={t.saved.backToSaved}
      />
    </div>
  );
}
