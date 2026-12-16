import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { BookOpen, Search } from "lucide-react";
import { BIBLE_BOOKS } from "@/lib/bible-books";

export const Route = createFileRoute("/_authenticated/bible/")({
  head: () => ({
    meta: [
      { title: "Read the Bible — Selah" },
      { name: "description", content: "Read the World English Bible inside Selah — every book and chapter, with your own highlights saved to your account." },
      { property: "og:title", content: "Read the Bible — Selah" },
      { property: "og:description", content: "Browse all 66 books and read chapter by chapter, with highlights that follow you." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: BibleIndexPage,
});

function BibleIndexPage() {
  const [q, setQ] = useState("");

  const groups = useMemo(() => {
    const term = q.trim().toLowerCase();
    const books = term ? BIBLE_BOOKS.filter((b) => b.name.toLowerCase().includes(term)) : BIBLE_BOOKS;
    return {
      OT: books.filter((b) => b.testament === "OT"),
      NT: books.filter((b) => b.testament === "NT"),
    };
  }, [q]);

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 pb-12 sm:px-6 md:px-8 md:py-14 space-y-6 sm:space-y-8 animate-fade-in">
      <header>
        <span className="inline-flex items-center gap-2 rounded-full bg-gradient-prayer px-3 py-1 text-xs font-medium uppercase tracking-wider text-primary-foreground shadow-soft">
          <BookOpen className="h-3 w-3" /> Bible
        </span>
        <h1 className="mt-4 text-3xl font-semibold md:text-[42px]">Read the whole story.</h1>
        <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground md:text-base">
          The World English Bible, stored with Selah. Tap any verse as you read to highlight or copy it.
        </p>
      </header>

      <div className="space-y-2">
        <div className="selah-card flex min-h-12 items-center gap-2.5 px-3.5 py-2">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Find a book…"
            className="w-full min-w-0 bg-transparent text-base sm:text-sm focus:outline-none"
          />
        </div>
        <p className="text-xs text-muted-foreground px-1">
          Searching by topic, emotion, or question instead of a book?{" "}
          <Link
            to="/truth"
            search={q.trim() ? { q: q.trim() } : {}}
            className="text-primary hover:underline underline-offset-4"
          >
            Search in Truth →
          </Link>
        </p>
      </div>

      {(["OT", "NT"] as const).map((t) => (
        groups[t].length > 0 && (
          <section key={t} className="space-y-3">
            <h2 className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
              {t === "OT" ? "Old Testament" : "New Testament"}
            </h2>
            <ul className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {groups[t].map((b) => (
                <li key={b.slug}>
                  <Link
                    to="/bible/$book"
                    params={{ book: b.slug }}
                    className="selah-card flex min-h-11 items-center justify-between gap-2 px-3.5 py-3 transition-all hover:border-primary/40 active:scale-[0.99]"
                  >
                    <span className="truncate text-sm font-medium">{b.name}</span>
                    <span className="shrink-0 text-[11px] text-muted-foreground">{b.chapters}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )
      ))}

      {groups.OT.length === 0 && groups.NT.length === 0 && (
        <p className="selah-card p-6 text-center text-sm text-muted-foreground">No book matches that name.</p>
      )}
    </div>
  );
}
