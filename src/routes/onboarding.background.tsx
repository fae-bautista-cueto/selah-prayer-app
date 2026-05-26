import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/onboarding/background")({
  beforeLoad: () => { throw redirect({ to: "/onboarding/welcome" }); },
});
