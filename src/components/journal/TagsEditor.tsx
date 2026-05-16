import { useState, type KeyboardEvent } from "react";
import { X } from "lucide-react";

export function TagsEditor({ value, onChange, suggestions = [] }: { value: string[]; onChange: (t: string[]) => void; suggestions?: string[] }) {
  const [input, setInput] = useState("");

  function add(raw: string) {
    const t = raw.trim().replace(/^#/, "").toLowerCase();
    if (!t || value.includes(t) || value.length >= 10) return;
    onChange([...value, t]);
    setInput("");
  }

  function remove(t: string) { onChange(value.filter((x) => x !== t)); }

  function onKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" || e.key === ",") { e.preventDefault(); add(input); }
    else if (e.key === "Backspace" && !input && value.length) remove(value[value.length - 1]);
  }

  const remaining = suggestions.filter((s) => !value.includes(s));

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-border bg-background/60 p-2">
        {value.map((t) => (
          <span key={t} className="inline-flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
            #{t}
            <button type="button" onClick={() => remove(t)} aria-label={`Remove ${t}`} className="hover:text-foreground">
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={onKey}
          onBlur={() => input && add(input)}
          placeholder={value.length ? "" : "Add a tag…"}
          className="flex-1 min-w-[80px] bg-transparent text-xs outline-none placeholder:text-muted-foreground"
          maxLength={40}
        />
      </div>
      {remaining.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {remaining.map((s) => (
            <button key={s} type="button" onClick={() => add(s)} className="rounded-full border border-dashed border-border px-2 py-0.5 text-[11px] text-muted-foreground hover:text-foreground hover:border-solid">
              + {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
