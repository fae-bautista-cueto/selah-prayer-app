import { Link, useRouterState } from "@tanstack/react-router";
import { BookOpen, Globe2, Sparkles, User, Users } from "lucide-react";
import { cn } from "@/lib/utils";

const items = [
  { to: "/", icon: Sparkles, label: "Truth" },
  { to: "/prayer-map", icon: Globe2, label: "Prayer Map" },
  { to: "/circles", icon: Users, label: "Circles" },
  { to: "/journal", icon: BookOpen, label: "Journal" },
  { to: "/profile", icon: User, label: "Profile" },
] as const;

function isActive(path: string, to: string) {
  if (to === "/") return path === "/" || path.startsWith("/truth");
  return path === to || path.startsWith(`${to}/`);
}

export function BottomNav() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  return (
    <nav className="fixed bottom-3 inset-x-3 md:hidden z-40">
      <ul className="glass mx-auto flex max-w-md items-center justify-around rounded-full px-2 py-2 shadow-soft">
        {items.map((it) => {
          const active = isActive(path, it.to);
          const Icon = it.icon;
          return (
            <li key={it.to}>
              <Link
                to={it.to}
                aria-label={it.label}
                className={cn(
                  "flex flex-col items-center justify-center gap-0.5 rounded-full px-3 py-1.5 transition-all",
                  active ? "bg-[var(--gradient-cta)] text-primary-foreground shadow-soft" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon className="h-5 w-5" />
                <span className="text-[10px] tracking-wide">{it.label.split(" ")[0]}</span>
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
  return (
    <aside className="hidden md:flex w-60 shrink-0 flex-col px-5 py-8 sticky top-0 h-screen bg-background/55 backdrop-blur-md">
      <Link to="/" className="mb-8 px-3 text-xl font-semibold tracking-tight">
        Selah
      </Link>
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
                    ? "bg-[var(--gradient-cta)] text-primary-foreground shadow-soft"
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
    </aside>
  );
}
