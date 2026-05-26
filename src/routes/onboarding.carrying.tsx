import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/onboarding/carrying")({
  beforeLoad: () => { throw redirect({ to: "/onboarding/welcome" }); },
});
