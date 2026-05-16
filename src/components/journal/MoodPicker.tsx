import { MOODS, MOOD_META, type Mood } from "./JournalMeta";

export function MoodPicker({ value, onChange }: { value: Mood | null; onChange: (m: Mood | null) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {MOODS.map((m) => {
        const meta = MOOD_META[m];
        const active = value === m;
        return (
          <button
            key={m}
            type="button"
            onClick={() => onChange(active ? null : m)}
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs transition-all ${
              active
                ? `border-transparent ${meta.tint} shadow-soft`
                : "border-border bg-background/60 text-muted-foreground hover:text-foreground"
            }`}
          >
            <span>{meta.emoji}</span>
            {meta.label}
          </button>
        );
      })}
    </div>
  );
}
