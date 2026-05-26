import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/onboarding/ready")({
  beforeLoad: () => { throw redirect({ to: "/onboarding/tour" }); },
});
