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
      <ul className="flex items-center justify-around max-w-md mx-auto px-2 py-2 rounded-full bg-card backdrop-blur-xl shadow-soft">
        {items.map((it) => {
          const active = isActive(path, it.to);
          const Icon = it.icon;
          return (
            <li key={it.to}>
              <Link
                to={it.to}
                aria-label={it.label}
                className={cn(
                  "flex flex-col items-center justify-center gap-0.5 px-3 py-1.5 rounded-full transition-colors",
                  active ? "text-primary" : "text-muted-foreground hover:text-foreground",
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
    <aside className="hidden md:flex w-56 shrink-0 bg-background/60 backdrop-blur-md flex-col py-8 px-4 sticky top-0 h-screen">
      <Link to="/" className="px-3 mb-8 text-xl font-medium tracking-tight">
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
