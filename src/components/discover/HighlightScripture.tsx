import { useMemo } from "react";

type HighlightScriptureProps = {
  /** Verbatim Scripture text from the Tuxr Bible API. Never modified. */
  text: string;
  /** Exact substrings verified against `text` to emphasize non-destructively. */
  phrases: string[];
};

type Segment = {
  text: string;
  highlighted: boolean;
};

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Splits verbatim Scripture into non-overlapping highlighted and plain segments.
 * Preserves every single character of the original Scripture text verbatim.
 */
export function HighlightScripture({ text, phrases }: HighlightScriptureProps) {
  const segments = useMemo<Segment[]>(() => {
    const valid = phrases
      .map((p) => p.trim())
      .filter((p) => p.length >= 3)
      .sort((a, b) => b.length - a.length);

    if (valid.length === 0) {
      return [{ text, highlighted: false }];
    }

    const pattern = new RegExp(`(${valid.map(escapeRegExp).join("|")})`, "gi");
    const out: Segment[] = [];
    let lastIndex = 0;

    for (const match of text.matchAll(pattern)) {
      const start = match.index ?? 0;
      const value = match[0];
      if (!value) continue;

      if (start > lastIndex) {
        out.push({ text: text.slice(lastIndex, start), highlighted: false });
      }
      out.push({ text: text.slice(start, start + value.length), highlighted: true });
      lastIndex = start + value.length;
    }

    if (lastIndex < text.length) {
      out.push({ text: text.slice(lastIndex), highlighted: false });
    }

    return out.length > 0 ? out : [{ text, highlighted: false }];
  }, [text, phrases]);

  return (
    <>
      {segments.map((seg, idx) =>
        seg.highlighted ? (
          <mark
            key={idx}
            className="rounded-xs bg-journal/15 px-0.5 text-foreground decoration-journal/40"
          >
            {seg.text}
          </mark>
        ) : (
          <span key={idx}>{seg.text}</span>
        ),
      )}
    </>
  );
}
