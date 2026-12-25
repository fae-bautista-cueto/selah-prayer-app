import { createFileRoute, redirect } from "@tanstack/react-router";

type DiscoverRedirectSearch = {
  q?: string;
  translation?: string;
};

export const Route = createFileRoute("/discover")({
  staticData: { sitemap: false },
  validateSearch: (search: Record<string, unknown>): DiscoverRedirectSearch => ({
    q: typeof search.q === "string" && search.q.trim() ? search.q.trim() : undefined,
    translation:
      typeof search.translation === "string" && search.translation.trim()
        ? search.translation.trim().toLowerCase()
        : undefined,
  }),
  beforeLoad: ({ search }) => {
    throw redirect({
      to: "/truth",
      search: {
        q: search.q,
        translation: search.translation,
      },
      replace: true,
    });
  },
  component: () => null,
});
