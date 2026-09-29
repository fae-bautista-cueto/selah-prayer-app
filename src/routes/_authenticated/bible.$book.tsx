import { createFileRoute, Outlet, notFound } from "@tanstack/react-router";
import { findBook } from "@/lib/bible-books";

export const Route = createFileRoute("/_authenticated/bible/$book")({
  loader: ({ params }) => {
    if (!findBook(params.book)) throw notFound();
    return {};
  },
  component: () => <Outlet />,
});
