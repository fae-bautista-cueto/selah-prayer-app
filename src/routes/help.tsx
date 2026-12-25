import { createFileRoute } from "@tanstack/react-router";
import { HelpCircle } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { MobileBackBar } from "@/components/nav/MobileBackBar";

export const Route = createFileRoute("/help")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "Help & FAQ — Selah Guided Way" },
      { name: "description", content: "Answers to common questions about using Selah Guided Way." },
    ],
  }),
  component: HelpPage,
});

const FAQ = [
  { q: "What is Selah Guided Way?", a: "A quiet guided way for honest faith — search Scripture for what you're going through, save passages, connect with fellow believers, and pray together." },
  { q: "Is my data private?", a: "Your saved bookmarks, highlights, and account details are visible only to you. Prayer requests can be shared anonymously or with your name." },
  { q: "Can I delete my account?", a: "Yes. Open Settings → Delete account. This permanently removes your saved bookmarks, highlights, prayers, connections, and preferences." },
  { q: "Why are there limits on prayers?", a: "To keep Selah Guided Way a safe, healthy space we cap daily prayer requests (5/day)." },
  { q: "How do I report something harmful?", a: "Tap the three-dot menu on any prayer and choose Report. Three reports in 30 days place an account in a limited state." },
];

function HelpPage() {
  const { user } = useAuth();
  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 md:px-8 py-6 sm:py-10 pb-12 space-y-5 sm:space-y-6 animate-fade-in">
      <MobileBackBar
        label={user ? "Back to settings" : "Back to Selah Guided Way"}
        fallbackTo={user ? "/settings" : "/truth"}
      />

      <header className="space-y-2.5">
        <p className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.16em] text-primary">
          <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" /> Support
        </p>
        <h1 className="text-2xl font-semibold tracking-tight text-balance sm:text-[28px] md:text-[32px] md:leading-[1.18]">
          Help &amp; FAQ
        </h1>
        <p className="text-sm text-muted-foreground sm:text-base">
          Quick answers to common questions about Selah Guided Way.
        </p>
      </header>
      <ul className="space-y-3">
        {FAQ.map(({ q, a }) => (
          <li key={q} className="selah-card p-4 md:p-5">
            <p className="font-medium text-sm">{q}</p>
            <p className="text-sm text-muted-foreground mt-2 leading-relaxed">{a}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
