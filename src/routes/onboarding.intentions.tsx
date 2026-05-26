import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/onboarding/intentions")({
  beforeLoad: () => { throw redirect({ to: "/onboarding/welcome" }); },
});
