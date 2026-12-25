import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { findBook } from "@/lib/bible-books";
import { MobileBackBar } from "@/components/nav/MobileBackBar";
import { useAppLanguage } from "@/hooks/use-app-language";

export const Route = createFileRoute("/_authenticated/bible/$book/")({
  staticData: { sitemap: false },
  loader: ({ params }) => {
    const book = findBook(params.book);
    if (!book) throw notFound();
    return { book };
  },
  head: ({ params }) => {
    const name = findBook(params.book)?.name ?? "Bible";
    return {
      meta: [
        { title: `${name} — Selah Guided Way` },
        { name: "description", content: `Choose a chapter of ${name} to read in Selah Guided Way.` },
        { property: "og:title", content: `${name} — Selah Guided Way` },
        { property: "og:description", content: `Choose a chapter of ${name} to read in Selah Guided Way.` },
        { property: "og:type", content: "article" },
        { name: "twitter:card", content: "summary" },
      ],
    };
  },
  component: BookPage,
});

function BookPage() {
  const { book } = Route.useLoaderData();
  const { t } = useAppLanguage();
  const chapters = Array.from({ length: book.chapters }, (_, i) => i + 1);

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 pb-12 sm:px-6 md:px-8 md:py-14 space-y-6 sm:space-y-8 animate-fade-in">
      <header className="space-y-2">
        <MobileBackBar label={t.nav.bible} fallbackTo="/bible" preferHistory={false} />
        <h1 className="text-2xl font-semibold tracking-tight text-balance sm:text-[28px] md:text-[32px] md:leading-[1.18]">
          {book.name}
        </h1>
        <p className="text-xs font-medium uppercase tracking-[0.16em] text-muted-foreground tabular-nums">
          {book.testament === "OT" ? t.bible.oldTestament : t.bible.newTestament} · {book.chapters} {t.bible.chaptersCount}
        </p>
      </header>

      <ul className="grid grid-cols-5 gap-2 sm:grid-cols-8">
        {chapters.map((c) => (
          <li key={c}>
            <Link
              to="/bible/$book/$chapter"
              params={{ book: book.slug, chapter: String(c) }}
              className="selah-card flex h-11 items-center justify-center text-sm font-medium tabular-nums transition-all hover:border-primary/40 active:scale-[0.97]"
            >
              {c}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
