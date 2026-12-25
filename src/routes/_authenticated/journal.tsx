import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/journal")({
  staticData: { sitemap: false },
  beforeLoad: () => {
    throw redirect({ to: "/truth", replace: true });
  },
  component: () => null,
});
