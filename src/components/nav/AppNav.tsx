import { Link, useRouterState } from "@tanstack/react-router";
import { BookMarked, Globe2, Search, Sparkles, User } from "lucide-react";
import { cn } from "@/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { getFirebaseUserProfile } from "@/integrations/firebase/client";
import { PWAInstallButton } from "@/components/pwa/PWAInstallButton";

function useDisplayName() {
  const { user } = useAuth();
  const { data } = useQuery({
    queryKey: ["profile-identity", user?.id, user?.provider],
    enabled: Boolean(user?.id),
    staleTime: 60_000,
    queryFn: async () => {
      if (!user?.id) return null;
      if (user.provider === "firebase") {
        const fbProfile = await getFirebaseUserProfile(user.id).catch(() => null);
        return {
          name: fbProfile?.displayName || user.displayName || user.email?.split("@")[0] || null,
          avatar: fbProfile?.photoUrl || user.avatarUrl || null,
        };
      }
      const { data: row } = await supabase
        .from("profiles")
        .select("display_name, avatar_url")
        .eq("id", user.id)
        .maybeSingle();
      return {
        name: (row?.display_name as string | null) ?? (user.email?.split("@")[0] ?? null),
        avatar: (row?.avatar_url as string | null) ?? null,
      };
    },
  });
  return {
    name: user ? (data?.name ?? user.displayName ?? user.email?.split("@")[0] ?? null) : null,
    avatar: user ? (data?.avatar ?? user.avatarUrl ?? null) : null,
    email: user?.email ?? null,
  };
}

const items = [
  { to: "/truth", icon: Sparkles, label: "Truth", shortLabel: "Truth" },
  { to: "/bible", icon: BookMarked, label: "Bible", shortLabel: "Bible" },
  { to: "/prayer-map", icon: Globe2, label: "Prayer Map", shortLabel: "Map" },
  { to: "/prayer-search", icon: Search, label: "Prayer Search", shortLabel: "Prayers" },
  { to: "/profile", icon: User, label: "Profile", shortLabel: "Profile" },
] as const;

function isActive(path: string, to: string) {
  return path === to || path.startsWith(`${to}/`);
}

export function BottomNav() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  return (
    <nav
      aria-label="Primary navigation"
      className="fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] inset-x-2 md:hidden z-40"
    >
      <ul className="glass mx-auto grid w-full max-w-lg grid-cols-5 items-center gap-0.5 rounded-full px-1.5 py-1.5 shadow-soft">
        {items.map((it) => {
          const active = isActive(path, it.to);
          const Icon = it.icon;
          return (
            <li key={it.to} className="min-w-0">
              <Link
                to={it.to}
                aria-label={it.label}
                className={cn(
                  "flex min-h-[48px] w-full flex-col items-center justify-center gap-0.5 rounded-full px-1 py-1.5 transition-all active:scale-95",
                  active ? "bg-primary text-primary-foreground shadow-soft" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="h-[18px] w-[18px] shrink-0" />
                <span className={cn("max-w-full truncate text-[10px] tracking-tight leading-none", active ? "font-medium" : "")}>
                  {it.shortLabel}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function DesktopSidebar() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const { name, avatar, email } = useDisplayName();
  const first = (name ?? "").split(" ")[0] || null;
  return (
    <aside className="hidden md:flex w-60 shrink-0 flex-col px-5 py-8 sticky top-0 h-screen bg-background/55 backdrop-blur-md">
      <Link to="/truth" className="mb-6 px-3 text-xl font-semibold tracking-tight">
        Selah
      </Link>
      {first && (
        <Link to="/profile" className="mb-6 mx-1 flex items-center gap-3 rounded-2xl px-2 py-2 hover:bg-background/60 transition">
          <Avatar className="h-9 w-9">
            {avatar && <AvatarImage src={avatar} alt="" />}
            <AvatarFallback className="text-xs">{first.slice(0, 1).toUpperCase()}</AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground leading-none">Hello,</p>
            <p className="text-sm font-medium truncate">{first}</p>
          </div>
        </Link>
      )}
      <ul className="space-y-1">
        {items.map((it) => {
          const active = isActive(path, it.to);
          const Icon = it.icon;
          return (
            <li key={it.to}>
              <Link
                to={it.to}
                className={cn(
                  "flex items-center gap-3 rounded-full px-3 py-2 text-sm transition-all",
                  active
                    ? "bg-gradient-cta text-primary-foreground shadow-soft"
                    : "text-muted-foreground hover:bg-background/60 hover:text-foreground",
                )}
              >
                <Icon className="h-4 w-4" />
                {it.label}
              </Link>
            </li>
          );
        })}
      </ul>
      <div className="mt-auto space-y-2 pt-4">
        <PWAInstallButton variant="sidebar" />
        {!first && email && (
          <p className="px-3 text-[11px] text-muted-foreground truncate">{email}</p>
        )}
      </div>
    </aside>
  );
}
