import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Bookmark, BookOpen, Search, X } from "lucide-react";
import { BIBLE_BOOKS } from "@/lib/bible-books";
import { useBibleTranslations } from "@/hooks/use-bible-translations";
import { useAppLanguage } from "@/hooks/use-app-language";
import {
  BibleVersionPickerButton,
  BibleVersionSheet,
} from "@/components/bible/BibleVersionSheet";
import { SavedBookmarksList } from "@/components/discover/SavedBookmarksList";
import { useDiscoverBookmarks } from "@/lib/discover-bookmarks";
import { cn } from "@/lib/utils";

type BibleSearch = {
  tab?: "books" | "bookmarks";
};

export const Route = createFileRoute("/_authenticated/bible/")({
  staticData: { sitemap: false },
  validateSearch: (search: Record<string, unknown>): BibleSearch => ({
    tab: search.tab === "bookmarks" ? "bookmarks" : search.tab === "books" ? "books" : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Read the Bible — Selah Guided Way" },
      {
        name: "description",
        content:
          "Read the whole truth across verified Bible translations inside Selah Guided Way — every book and chapter, with your own highlights saved to your account.",
      },
      { property: "og:title", content: "Read the Bible — Selah Guided Way" },
      {
        property: "og:description",
        content:
          "Browse all 66 books across multiple Bible translations and read chapter by chapter, with highlights that follow you.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: BibleIndexPage,
});

function BibleIndexPage() {
  const { tab } = Route.useSearch();
  const [q, setQ] = useState("");
  const [view, setView] = useState<"books" | "bookmarks">(tab === "bookmarks" ? "bookmarks" : "books");
  const [versionSheetOpen, setVersionSheetOpen] = useState(false);

  useEffect(() => {
    if (tab === "bookmarks" || tab === "books") {
      setView(tab);
    }
  }, [tab]);
  const { t } = useAppLanguage();
  const { bookmarks } = useDiscoverBookmarks();
  const {
    translations,
    selectedId,
    activeTranslation,
    selectTranslation,
    isLoading: versionsLoading,
  } = useBibleTranslations();

  const groups = useMemo(() => {
    const term = q.trim().toLowerCase();
    const books = term
      ? BIBLE_BOOKS.filter((b) => b.name.toLowerCase().includes(term))
      : BIBLE_BOOKS;
    return {
      OT: books.filter((b) => b.testament === "OT"),
      NT: books.filter((b) => b.testament === "NT"),
    };
  }, [q]);

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 pb-12 sm:px-6 md:px-8 md:py-10 space-y-6 animate-fade-in">
      <header className="space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.16em] text-primary">
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" /> {t.bible.eyebrow}
            </p>
            <h1 className="text-2xl font-semibold tracking-tight text-balance sm:text-[28px] md:text-[32px] md:leading-[1.18]">
              {t.bible.heading}
            </h1>
          </div>

          <BibleVersionPickerButton
            translations={translations}
            selectedId={selectedId}
            loading={versionsLoading && translations.length === 0}
            onClick={() => setVersionSheetOpen(true)}
            className="w-full sm:w-auto sm:max-w-[17rem]"
          />
        </div>

        <p className="max-w-xl text-sm leading-relaxed text-muted-foreground">
          {t.bible.readingIn}{" "}
          <span className="font-medium text-foreground">
            {activeTranslation?.name ?? "World English Bible"}
          </span>
          . {t.bible.tapVersionHint}
        </p>

        {/* Quiet Books / Saved Bookmarks switch */}
        <div
          role="tablist"
          aria-label="Bible sections"
          className="inline-flex max-w-full rounded-full border border-border/80 bg-card/85 p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={view === "books"}
            onClick={() => setView("books")}
            className={cn(
              "inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2 text-xs font-medium transition",
              view === "books"
                ? "bg-primary text-primary-foreground shadow-2xs"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Books</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === "bookmarks"}
            onClick={() => setView("bookmarks")}
            className={cn(
              "inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-2 text-xs font-medium transition",
              view === "bookmarks"
                ? "bg-primary text-primary-foreground shadow-2xs"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Bookmark className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Saved Bookmarks</span>
            {bookmarks.length > 0 && (
              <span
                className={cn(
                  "tabular-nums text-[11px]",
                  view === "bookmarks" ? "text-primary-foreground/85" : "text-muted-foreground",
                )}
              >
                ({bookmarks.length})
              </span>
            )}
          </button>
        </div>
      </header>

      {view === "bookmarks" ? (
        <SavedBookmarksList />
      ) : (
        <>
          <div className="space-y-2">
            <div className="selah-card flex min-h-11 items-center gap-2.5 px-3.5 py-2">
              <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={t.bible.findBookPlaceholder}
                aria-label={t.bible.findBookPlaceholder}
                className="w-full min-w-0 bg-transparent text-base sm:text-sm text-foreground placeholder:text-muted-foreground/75 focus:outline-none"
              />
              {q && (
                <button
                  type="button"
                  onClick={() => setQ("")}
                  aria-label="Clear search"
                  className="-mr-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <p className="text-xs text-muted-foreground px-1">
              {t.bible.searchTopicPrefix}{" "}
              <Link
                to="/truth"
                search={q.trim() ? { q: q.trim() } : {}}
                className="text-primary hover:underline underline-offset-4"
              >
                {t.bible.searchInTruth}
              </Link>
            </p>
          </div>

          {(["OT", "NT"] as const).map(
            (testament) =>
              groups[testament].length > 0 && (
                <section key={testament} className="space-y-3">
                  <h2 className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground">
                    {testament === "OT" ? t.bible.oldTestament : t.bible.newTestament}
                  </h2>
                  <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    {groups[testament].map((b) => (
                      <li key={b.slug}>
                        <Link
                          to="/bible/$book"
                          params={{ book: b.slug }}
                          className="selah-card flex min-h-11 items-center justify-between gap-2 px-3.5 py-3 transition-all hover:border-primary/40 active:scale-[0.99]"
                        >
                          <span className="truncate text-sm font-medium">{b.name}</span>
                          <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                            {b.chapters}
                          </span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              ),
          )}

          {groups.OT.length === 0 && groups.NT.length === 0 && (
            <p className="selah-card p-6 text-center text-sm text-muted-foreground">
              {t.bible.noBookMatch}
            </p>
          )}
        </>
      )}

      <BibleVersionSheet
        open={versionSheetOpen}
        translations={translations}
        selectedId={selectedId}
        onSelect={selectTranslation}
        onClose={() => setVersionSheetOpen(false)}
      />
    </div>
  );
}
