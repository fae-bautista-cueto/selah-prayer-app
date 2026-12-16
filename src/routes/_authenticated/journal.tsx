import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/journal")({
  beforeLoad: () => {
    throw redirect({ to: "/truth", replace: true });
  },
  component: () => null,
});
