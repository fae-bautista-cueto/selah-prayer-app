import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/onboarding/ready")({
  staticData: { sitemap: false },
  beforeLoad: () => { throw redirect({ to: "/onboarding/tour" }); },
});
