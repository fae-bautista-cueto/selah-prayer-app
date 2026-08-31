/**
 * Local Bible lookup helpers. Everything is served from our own database —
 * no external Bible API is ever called.
 */
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export type LocalPassage = {
  reference: string;
  text: string;
  translation: string;
  context: {
    who_wrote_it: string;
    who_it_was_written_to: string;
    what_it_means: string;
    scholarship_note: string | null;
  };
};

function serverClient() {
  return createClient<Database>(
    process.env["SUPABASE_URL"]!,
    process.env["SUPABASE_PUBLISHABLE_KEY"]!,
    { auth: { storage: undefined, persistSession: false, autoRefreshToken: false } },
  );
}

/** Finds a stored passage + its historical context by human reference (e.g. "Philippians 4:6-7"). */
export async function findLocalPassage(reference: string): Promise<LocalPassage | null> {
  const ref = reference.trim();
  if (!ref) return null;

  const supabase = serverClient();

  const { data: ctx } = await supabase
    .from("verse_context")
    .select("reference, who_wrote_it, who_it_was_written_to, what_it_means, scholarship_note, verse_id, end_verse_id")
    .ilike("reference", ref)
    .maybeSingle();

  if (!ctx) return null;

  const ids = [ctx.verse_id, ctx.end_verse_id].filter(Boolean) as string[];
  const { data: rows } = await supabase
    .from("bible_verses")
    .select("verse, text, translation")
    .in("id", ids);

  const ordered = (rows ?? []).slice().sort((a, b) => a.verse - b.verse);
  if (ordered.length === 0) return null;

  return {
    reference: ctx.reference,
    text: ordered.map((r) => r.text).join(" "),
    translation: ordered[0].translation,
    context: {
      who_wrote_it: ctx.who_wrote_it,
      who_it_was_written_to: ctx.who_it_was_written_to,
      what_it_means: ctx.what_it_means,
      scholarship_note: ctx.scholarship_note,
    },
  };
}
