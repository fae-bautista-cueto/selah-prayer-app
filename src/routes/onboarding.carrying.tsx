import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/onboarding/carrying")({
  staticData: { sitemap: false },
  beforeLoad: () => { throw redirect({ to: "/onboarding/welcome" }); },
});
