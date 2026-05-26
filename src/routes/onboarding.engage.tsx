import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/onboarding/engage")({
  beforeLoad: () => { throw redirect({ to: "/onboarding/welcome" }); },
});
