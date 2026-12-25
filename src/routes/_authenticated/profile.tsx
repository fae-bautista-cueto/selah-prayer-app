import { useEffect } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  normalizeHomeTab,
  type ProfileActivityTab,
} from "@/components/profile/ProfileActivitySection";
import { LoadingScreen } from "@/components/LoadingScreen";

const VALID_TABS: readonly ProfileActivityTab[] = [
  "saved",
  "prayers",
  "connections",
  "commitments",
  "encouragements",
  "bookmarks",
];

export const Route = createFileRoute("/_authenticated/profile")({
  staticData: { sitemap: false },
  validateSearch: (
    search: Record<string, unknown>,
  ): { tab?: ProfileActivityTab; prayerId?: string } => {
    const raw = typeof search.tab === "string" ? search.tab : undefined;
    const prayerId =
      typeof search.prayerId === "string" && search.prayerId.trim()
        ? search.prayerId.trim()
        : undefined;
    const out: { tab?: ProfileActivityTab; prayerId?: string } = {};
    if (raw && (VALID_TABS as readonly string[]).includes(raw)) {
      out.tab = raw as ProfileActivityTab;
    }
    if (prayerId) out.prayerId = prayerId;
    return out;
  },
  component: ProfileRedirectPage,
});

function ProfileRedirectPage() {
  const navigate = useNavigate();
  const search = Route.useSearch();

  useEffect(() => {
    const hash = typeof window !== "undefined" ? window.location.hash : "";
    if (hash === "#notifications") {
      void navigate({ to: "/settings", hash: "notifications", replace: true });
      return;
    }

    const nextSearch: { tab?: ReturnType<typeof normalizeHomeTab>; prayerId?: string } = {};
    if (search.tab) nextSearch.tab = normalizeHomeTab(search.tab);
    if (search.prayerId) nextSearch.prayerId = search.prayerId;

    void navigate({
      to: "/home",
      search: nextSearch,
      replace: true,
    });
  }, [navigate, search.prayerId, search.tab]);

  return <LoadingScreen variant="fullscreen" />;
}
