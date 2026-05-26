import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/onboarding/notifications")({
  beforeLoad: () => { throw redirect({ to: "/onboarding/tour" }); },
});
