import { createFileRoute } from "@tanstack/react-router";
import { Shield } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { MobileBackBar } from "@/components/nav/MobileBackBar";

export const Route = createFileRoute("/privacy")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "Privacy & Terms — Selah Guided Way" },
      { name: "description", content: "How Selah Guided Way handles your data and the terms of using the app." },
    ],
  }),
  component: PrivacyPage,
});

function PrivacyPage() {
  const { user } = useAuth();
  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 md:px-8 py-6 sm:py-10 pb-12 space-y-5 sm:space-y-6 animate-fade-in">
      <MobileBackBar
        label={user ? "Back to settings" : "Back to Selah Guided Way"}
        fallbackTo={user ? "/settings" : "/truth"}
      />

      <header className="space-y-2.5">
        <p className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.16em] text-primary">
          <Shield className="h-3.5 w-3.5" aria-hidden="true" /> Trust &amp; Safety
        </p>
        <h1 className="text-2xl font-semibold tracking-tight text-balance sm:text-[28px] md:text-[32px] md:leading-[1.18]">
          Privacy &amp; Terms
        </h1>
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
          Selah Guided Way is a place for honest faith — not a platform for spam, harassment, doctrinal disputes,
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
