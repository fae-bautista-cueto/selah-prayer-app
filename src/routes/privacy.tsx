import { createFileRoute, Link } from "@tanstack/react-router";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy & Terms — Selah" },
      { name: "description", content: "How Selah handles your data and the terms of using the app." },
    ],
  }),
  component: PrivacyPage,
});

function PrivacyPage() {
  const { user } = useAuth();
  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 md:px-8 py-6 sm:py-10 pb-12 space-y-5 sm:space-y-6 animate-fade-in">
      <header className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight">Privacy & Terms</h1>
        <p className="text-muted-foreground">
          <Link to={user ? "/profile" : "/truth"} className="text-primary hover:underline">
            {user ? "Back to profile" : "Back to Selah"}
          </Link>
        </p>
      </header>

      <section className="selah-card p-5 space-y-3">
        <h2 className="font-medium">What we collect</h2>
        <p className="text-sm text-muted-foreground leading-relaxed">
          Your email, the profile details you choose to share, Bible highlights, and prayer
          requests. We do not sell your data.
        </p>
      </section>

      <section className="selah-card p-5 space-y-3">
        <h2 className="font-medium">Who can see what</h2>
        <ul className="text-sm text-muted-foreground leading-relaxed list-disc pl-5 space-y-1">
          <li>Bible highlights and account details — only you.</li>
          <li>Prayer requests — visible on the Prayer Map, anonymously or with your name.</li>
          <li>Comments on a prayer require the poster's approval before becoming public.</li>
        </ul>
      </section>

      <section className="selah-card p-5 space-y-3">
        <h2 className="font-medium">Community standards</h2>
        <p className="text-sm text-muted-foreground leading-relaxed">
          Selah is a place for honest faith — not a platform for spam, harassment, doctrinal disputes,
          or self-promotion. Reported content can be hidden automatically; users with repeated reports
          may be temporarily limited.
        </p>
      </section>

      <section className="selah-card p-5 space-y-3">
        <h2 className="font-medium">Your rights</h2>
        <p className="text-sm text-muted-foreground leading-relaxed">
          You can edit your onboarding answers, delete individual entries, or remove your account at any
          time from Profile.
        </p>
      </section>
    </div>
  );
}
