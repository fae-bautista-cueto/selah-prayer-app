import { createFileRoute, Link } from "@tanstack/react-router";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/help")({
  head: () => ({
    meta: [
      { title: "Help & FAQ — Selah" },
      { name: "description", content: "Answers to common questions about using Selah." },
    ],
  }),
  component: HelpPage,
});

const FAQ = [
  { q: "What is Selah?", a: "A quiet place for honest faith — search Scripture for what you're going through, pray, journal, and walk with others." },
  { q: "Is my data private?", a: "Your journal entries and onboarding answers are visible only to you. Prayer requests can be shared globally or limited to a circle." },
  { q: "Can I delete my account?", a: "Yes. Open Profile → Delete account. This permanently removes your sessions, journal, prayers, and preferences." },
  { q: "Why are there limits on prayers and circles?", a: "To keep Selah a safe, healthy space we cap prayer requests (5/day), circle creation (3/user), and circle size (50 members)." },
  { q: "How do I report something harmful?", a: "Tap the three-dot menu on any prayer and choose Report. Three reports in 30 days place an account in a limited state." },
];

function HelpPage() {
  const { user } = useAuth();
  return (
    <div className="max-w-2xl mx-auto px-5 md:px-8 py-10 pb-32 space-y-8 animate-fade-in">
      <header className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight">Help & FAQ</h1>
        <p className="text-muted-foreground">
          Quick answers.{" "}
          <Link to={user ? "/profile" : "/truth"} className="text-primary hover:underline">
            {user ? "Back to profile" : "Back to Selah"}
          </Link>
          .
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
