import { createFileRoute, Link } from "@tanstack/react-router";
import { Heart, Shield, Users, MessageCircle, EyeOff, AlertTriangle, Sparkles } from "lucide-react";
import { MobileBackBar } from "@/components/nav/MobileBackBar";

export const Route = createFileRoute("/guidelines")({
  staticData: { sitemap: true },
  head: () => ({
    meta: [
      { title: "Community Guidelines — Selah Guided Way" },
      { name: "description", content: "How we keep Selah Guided Way a safe, honest, prayer-centred community: what belongs here, what doesn't, and how reports work." },
      { property: "og:title", content: "Community Guidelines — Selah Guided Way" },
      { property: "og:description", content: "How we keep Selah Guided Way a safe, honest, prayer-centred community: what belongs here, what doesn't, and how reports work." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: GuidelinesPage,
});

function GuidelinesPage() {
  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 md:px-8 py-6 sm:py-10 pb-12 space-y-5 sm:space-y-6 animate-fade-in">
      <MobileBackBar label="Back" fallbackTo="/prayer-map" />

      <header className="space-y-2.5">
        <p className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.16em] text-primary">
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Community
        </p>
        <h1 className="text-2xl font-semibold tracking-tight text-balance sm:text-[28px] md:text-[32px] md:leading-[1.18]">
          Community Guidelines
        </h1>
        <p className="text-sm text-muted-foreground leading-relaxed sm:text-base">
          Selah Guided Way is a quiet guided way for honest faith. These guidelines keep the community safe, kind, and prayer-centred.
        </p>
        <p className="text-muted-foreground text-sm pt-1">
          <Link to="/privacy" className="text-primary hover:underline underline-offset-4">Privacy &amp; Terms</Link>
          {" · "}
          <Link to="/help" className="text-primary hover:underline underline-offset-4">Help &amp; FAQ</Link>
        </p>
      </header>

      <section className="selah-card p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Heart className="h-4 w-4 text-primary" />
          <h2 className="font-medium">Our posture</h2>
        </div>
        <p className="text-sm text-muted-foreground leading-relaxed">
          Every prayer request here comes from a real person in a real moment. We assume good faith,
          we move slowly, and we choose kindness over being right. We listen before we speak, and we
          pray before we respond.
        </p>
      </section>

      <section className="selah-card p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Shield className="h-4 w-4 text-primary" />
          <h2 className="font-medium">What belongs here</h2>
        </div>
        <ul className="text-sm text-muted-foreground leading-relaxed space-y-3">
          <li className="flex gap-2">
            <span className="text-primary">·</span>
            <span><strong>Share honestly</strong> — your struggle, doubt, or thanksgiving is welcome exactly as it is.</span>
          </li>
          <li className="flex gap-2">
            <span className="text-primary">·</span>
            <span><strong>Pray before you reply.</strong> A committed prayer is worth more than advice.</span>
          </li>
          <li className="flex gap-2">
            <span className="text-primary">·</span>
            <span><strong>Point to Scripture gently</strong>, with the person in mind rather than the argument.</span>
          </li>
          <li className="flex gap-2">
            <span className="text-primary">·</span>
            <span><strong>Respect anonymity.</strong> If someone posted anonymously, let them stay that way.</span>
          </li>
          <li className="flex gap-2">
            <span className="text-primary">·</span>
            <span><strong>Report anything that feels unsafe</strong> instead of confronting it publicly.</span>
          </li>
        </ul>
      </section>

      <section className="selah-card p-5 space-y-4">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-destructive" />
          <h2 className="font-medium">What doesn't belong here</h2>
        </div>
        <ul className="text-sm text-muted-foreground leading-relaxed space-y-3">
          <li className="flex gap-2">
            <span className="text-destructive">·</span>
            <span><strong>No harassment, mockery, or shaming</strong> — especially of someone who just opened up.</span>
          </li>
          <li className="flex gap-2">
            <span className="text-destructive">·</span>
            <span><strong>No doctrinal fights</strong>, denominational point-scoring, or prophecy over someone's life.</span>
          </li>
          <li className="flex gap-2">
            <span className="text-destructive">·</span>
            <span><strong>No spam, fundraising, self-promotion</strong>, or recruiting into other groups.</span>
          </li>
          <li className="flex gap-2">
            <span className="text-destructive">·</span>
            <span><strong>No medical, legal, or crisis advice</strong> in place of professional help.</span>
          </li>
          <li className="flex gap-2">
            <span className="text-destructive">·</span>
            <span><strong>No sharing someone else's story</strong>, location, or details outside Selah Guided Way.</span>
          </li>
        </ul>
      </section>

      <section className="selah-card p-5 space-y-3">
        <div className="flex items-center gap-2">
          <EyeOff className="h-4 w-4 text-primary" />
          <h2 className="font-medium">Privacy & anonymity</h2>
        </div>
        <p className="text-sm text-muted-foreground leading-relaxed">
          You can post prayer requests anonymously. When you do, your name and profile are not shown
          to others. We still store your identity securely for safety and moderation purposes, but it is
          never displayed publicly. Please do not try to reveal the identity of anonymous posters.
        </p>
      </section>

      <section className="selah-card p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-primary" />
          <h2 className="font-medium">Connecting with others</h2>
        </div>
        <p className="text-sm text-muted-foreground leading-relaxed">
          You can request to connect with someone who prayed for you. Connection requests are private
          and must be accepted before any further interaction is possible. Anonymous prayer requests
          cannot receive connection requests, to protect the poster's identity.
        </p>
      </section>

      <section className="selah-card p-5 space-y-3">
        <div className="flex items-center gap-2">
          <MessageCircle className="h-4 w-4 text-primary" />
          <h2 className="font-medium">Responses & comments</h2>
        </div>
        <p className="text-sm text-muted-foreground leading-relaxed">
          Comments on a prayer request stay private until the person who posted it approves them. This
          gives the author control over their own thread and helps keep responses thoughtful and safe.
          Even after approval, all responses must follow these guidelines.
        </p>
      </section>

      <section className="selah-card p-5 space-y-3">
        <div className="flex items-center gap-2">
          <Shield className="h-4 w-4 text-primary" />
          <h2 className="font-medium">Reports &amp; consequences</h2>
        </div>
        <p className="text-sm text-muted-foreground leading-relaxed">
          Reported content can be hidden automatically while it's reviewed. Accounts with repeated reports
          may be temporarily limited, and serious harm — threats, exploitation, doxxing, or hate speech —
          means immediate removal. We review reports as quickly as we can and take action when necessary.
        </p>
      </section>

      <section className="selah-card p-5 space-y-3">
        <div className="flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 text-destructive" />
          <h2 className="font-medium">If someone is in danger</h2>
        </div>
        <p className="text-sm text-muted-foreground leading-relaxed">
          Selah Guided Way is not a crisis service. If you or someone else is at risk of harm, please contact local
          emergency services or a crisis line right away — then let us pray alongside you.
        </p>
      </section>

      <section className="selah-card p-5 space-y-3">
        <h2 className="font-medium">Keeping these guidelines fresh</h2>
        <p className="text-sm text-muted-foreground leading-relaxed">
          These guidelines may evolve as the community grows. If you have questions or suggestions,
          reach out through the feedback form in your Profile.
        </p>
      </section>
    </div>
  );
}
