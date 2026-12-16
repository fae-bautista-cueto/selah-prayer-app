import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";
import { findBook } from "@/lib/bible-books";

export const Route = createFileRoute("/_authenticated/bible/$book/")({
  loader: ({ params }) => {
    const book = findBook(params.book);
    if (!book) throw notFound();
    return { book };
  },
  head: ({ params }) => {
    const name = findBook(params.book)?.name ?? "Bible";
    return {
      meta: [
        { title: `${name} — Selah` },
        { name: "description", content: `Choose a chapter of ${name} to read in Selah.` },
        { property: "og:title", content: `${name} — Selah` },
        { property: "og:description", content: `Choose a chapter of ${name} to read in Selah.` },
        { property: "og:type", content: "article" },
        { name: "twitter:card", content: "summary" },
      ],
    };
  },
  component: BookPage,
});

function BookPage() {
  const { book } = Route.useLoaderData();
  const chapters = Array.from({ length: book.chapters }, (_, i) => i + 1);

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 pb-12 sm:px-6 md:px-8 md:py-14 space-y-6 sm:space-y-8 animate-fade-in">
      <header className="space-y-2.5 sm:space-y-3">
        <Link
          to="/bible"
          className="inline-flex min-h-10 -ml-1.5 items-center gap-1 rounded-lg px-1.5 text-xs font-medium text-muted-foreground hover:text-foreground"
        >
          <ChevronLeft className="h-3.5 w-3.5" /> All books
        </Link>
        <h1 className="text-3xl font-semibold md:text-[42px]">{book.name}</h1>
        <p className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
          {book.testament === "OT" ? "Old Testament" : "New Testament"} · Book {book.order} · {book.chapters} {book.chapters === 1 ? "chapter" : "chapters"}
        </p>
      </header>

      <ul className="grid grid-cols-5 gap-2 sm:grid-cols-8">
        {chapters.map((c) => (
          <li key={c}>
            <Link
              to="/bible/$book/$chapter"
              params={{ book: book.slug, chapter: String(c) }}
              className="selah-card flex h-11 items-center justify-center text-sm font-medium transition-all hover:border-primary/40 active:scale-[0.97]"
            >
              {c}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
