import { createFileRoute, Outlet, notFound } from "@tanstack/react-router";
import { findBook } from "@/lib/bible-books";

export const Route = createFileRoute("/_authenticated/bible/$book")({
  staticData: { sitemap: false },
  loader: ({ params }) => {
    if (!findBook(params.book)) throw notFound();
    return {};
  },
  component: BibleBookLayout,
});

function BibleBookLayout() {
  // Keep the chapter picker in the index route so matched chapters always mount.
  return <Outlet />;
}
