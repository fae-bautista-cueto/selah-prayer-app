import { Link, useRouterState } from "@tanstack/react-router";
import { Home, Search, HandHeart, BookOpen, User, Users } from "lucide-react";
import { cn } from "@/lib/utils";

const items = [
  { to: "/", icon: Home, label: "Home" },
  { to: "/search", icon: Search, label: "Search" },
  { to: "/prayer", icon: HandHeart, label: "Prayer" },
  { to: "/journal", icon: BookOpen, label: "Journal" },
  { to: "/profile", icon: User, label: "Profile" },
] as const;

const desktopExtras = [{ to: "/circles", icon: Users, label: "Circles" }] as const;

export function BottomNav() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  return (
    <nav className="fixed bottom-0 inset-x-0 md:hidden border-t border-border bg-background/85 backdrop-blur-lg z-40">
      <ul className="flex items-center justify-around max-w-md mx-auto px-2 py-2">
        {items.map((it) => {
          const active = it.to === "/" ? path === "/" : path.startsWith(it.to);
          const Icon = it.icon;
          return (
            <li key={it.to}>
              <Link
                to={it.to}
                aria-label={it.label}
                className={cn(
                  "flex flex-col items-center justify-center gap-0.5 px-3 py-1.5 rounded-lg transition-colors",
                  active ? "text-primary" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="h-5 w-5" />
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
  const all = [...items, ...desktopExtras];
  return (
    <aside className="hidden md:flex w-56 shrink-0 border-r border-border bg-background/60 backdrop-blur-md flex-col py-8 px-4 sticky top-0 h-screen">
      <Link to="/" className="px-3 mb-8 text-xl font-medium tracking-tight">
        Selah
      </Link>
      <ul className="space-y-1">
        {all.map((it) => {
          const active = it.to === "/" ? path === "/" : path.startsWith(it.to);
          const Icon = it.icon;
          return (
            <li key={it.to}>
              <Link
                to={it.to}
                className={cn(
                  "flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors",
                  active
                    ? "bg-accent text-foreground"
                    : "text-muted-foreground hover:text-foreground hover:bg-accent/50",
                )}
              >
                <Icon className="h-4 w-4" />
                {it.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </aside>
  );
}
