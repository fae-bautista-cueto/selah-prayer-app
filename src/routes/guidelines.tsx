import { createFileRoute, Link } from "@tanstack/react-router";

export const Route = createFileRoute("/guidelines")({
  head: () => ({
    meta: [
      { title: "Community Guidelines — Selah" },
      { name: "description", content: "How we keep Selah a safe, honest, prayer-centred community: what belongs here, what doesn't, and how reports work." },
      { property: "og:title", content: "Community Guidelines — Selah" },
      { property: "og:description", content: "How we keep Selah a safe, honest, prayer-centred community: what belongs here, what doesn't, and how reports work." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: GuidelinesPage,
});

const DO = [
  "Share honestly — your struggle, doubt, or thanksgiving is welcome exactly as it is.",
  "Pray before you reply. A committed prayer is worth more than advice.",
  "Point to Scripture gently, with the person in mind rather than the argument.",
  "Respect anonymity. If someone posted anonymously, let them stay that way.",
  "Report anything that feels unsafe instead of confronting it publicly.",
];

const DONT = [
  "No harassment, mockery, or shaming — especially of someone who just opened up.",
  "No doctrinal fights, denominational point-scoring, or prophecy over someone's life.",
  "No spam, fundraising, self-promotion, or recruiting into other groups.",
  "No medical, legal, or crisis advice in place of professional help.",
  "No sharing someone else's story, location, or details outside Selah.",
];

export default function GuidelinesPageDefault() {
  return <GuidelinesPage />;
}

function GuidelinesPage() {
  return (
    <div className="max-w-2xl mx-auto px-5 md:px-8 py-10 pb-32 space-y-6 animate-fade-in">
      <header className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight">Community Guidelines</h1>
        <p className="text-sm text-muted-foreground leading-relaxed">
          Selah is a quiet place for honest faith. These are the few things that keep it that way.
        </p>
        <p className="text-muted-foreground text-sm">
          <Link to="/privacy" className="text-primary hover:underline">Privacy &amp; Terms</Link>
          {" · "}
          <Link to="/help" className="text-primary hover:underline">Help &amp; FAQ</Link>
        </p>
      </header>

      <section className="selah-card p-5 space-y-3">
        <h2 className="font-medium">Our posture</h2>
        <p className="text-sm text-muted-foreground leading-relaxed">
          Every prayer request here comes from a real person in a real moment. We assume good faith,
          we move slowly, and we choose kindness over being right.
        </p>
      </section>

      <section className="selah-card p-5 space-y-3">
        <h2 className="font-medium">What belongs here</h2>
        <ul className="text-sm text-muted-foreground leading-relaxed list-disc pl-5 space-y-1">
          {DO.map((item) => <li key={item}>{item}</li>)}
        </ul>
      </section>

      <section className="selah-card p-5 space-y-3">
        <h2 className="font-medium">What doesn't</h2>
        <ul className="text-sm text-muted-foreground leading-relaxed list-disc pl-5 space-y-1">
          {DONT.map((item) => <li key={item}>{item}</li>)}
        </ul>
      </section>

      <section className="selah-card p-5 space-y-3">
        <h2 className="font-medium">Reports &amp; consequences</h2>
        <p className="text-sm text-muted-foreground leading-relaxed">
          Reported content can be hidden automatically while it's reviewed. Comments on a prayer stay
          private until the person who posted it approves them. Accounts with repeated reports may be
          temporarily limited, and serious harm — threats, exploitation, doxxing — means removal.
        </p>
      </section>

      <section className="selah-card p-5 space-y-3">
        <h2 className="font-medium">If someone is in danger</h2>
        <p className="text-sm text-muted-foreground leading-relaxed">
          Selah is not a crisis service. If you or someone else is at risk of harm, please contact local
          emergency services or a crisis line right away — then let us pray alongside you.
        </p>
      </section>
    </div>
  );
}
