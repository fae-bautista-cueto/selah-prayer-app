import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listJournal, createJournalEntry, updateJournalEntry, deleteJournalEntry } from "@/lib/journal.functions";
import { EmptyState } from "@/components/EmptyState";
import { Skeleton } from "@/components/ui/skeleton";
import { format } from "date-fns";
import { useEffect, useState } from "react";
import { BookOpen, MoreVertical, Pencil, Trash2, Plus, X } from "lucide-react";
import { toast } from "sonner";
import { KIND_META, MOOD_META, type JournalKind, type Mood } from "@/components/journal/JournalMeta";
import { MoodPicker } from "@/components/journal/MoodPicker";
import { TagsEditor } from "@/components/journal/TagsEditor";

export const Route = createFileRoute("/_authenticated/journal")({
  component: JournalPage,
});

type Entry = {
  id: string;
  kind: JournalKind;
  body: string | null;
  title: string | null;
  reference: string | null;
  verse_text: string | null;
  mood: string | null;
  tags: string[];
  session_id: string | null;
  created_at: string;
  updated_at: string;
  is_draft: boolean;
};

const KIND_OPTIONS: { value: JournalKind; label: string }[] = [
  { value: "reflection", label: "Reflection" },
  { value: "prayer", label: "Prayer" },
  { value: "answered_prayer", label: "Answered" },
  { value: "saved_verse", label: "Verse" },
];

function JournalPage() {
  const list = useServerFn(listJournal);
  const create = useServerFn(createJournalEntry);
  const update = useServerFn(updateJournalEntry);
  const del = useServerFn(deleteJournalEntry);
  const qc = useQueryClient();
  const { data = [], isLoading, isError, refetch } = useQuery({ queryKey: ["journal"], queryFn: () => list() });

  const [composing, setComposing] = useState<null | { mode: "new" | "edit"; entry?: Entry }>(null);
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [confirmDel, setConfirmDel] = useState<string | null>(null);

  useEffect(() => {
    if (!openMenu) return;
    function onKey(ev: KeyboardEvent) {
      if (ev.key === "Escape") setOpenMenu(null);
    }
    function onDocClick() {
      setOpenMenu(null);
    }
    window.addEventListener("keydown", onKey);
    window.addEventListener("click", onDocClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("click", onDocClick);
    };
  }, [openMenu]);

  function startNew() { setComposing({ mode: "new" }); }
  function startEdit(entry: Entry) { setComposing({ mode: "edit", entry }); }

  const delMut = useMutation({
    mutationFn: (id: string) => del({ data: { id } }),
    onSuccess: () => {
      toast.success("Deleted.");
      setConfirmDel(null);
      qc.invalidateQueries({ queryKey: ["journal"] });
      qc.invalidateQueries({ queryKey: ["my-stats"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="mx-auto max-w-3xl px-5 py-10 pb-32 md:px-8 space-y-8 animate-fade-in">
      <header className="flex items-start justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full bg-gradient-journal px-3 py-1 text-xs font-medium uppercase tracking-wider text-primary-foreground shadow-soft">
            <BookOpen className="h-3 w-3" /> Journal
          </span>
          <h1 className="mt-4 text-3xl font-semibold md:text-[42px]">A quiet record of grace.</h1>
        </div>
        <button onClick={startNew} className="inline-flex items-center gap-1.5 rounded-full bg-gradient-cta px-4 py-2 text-sm font-medium text-primary-foreground shadow-soft active:scale-[0.97]">
          <Plus className="h-3.5 w-3.5" /> New
        </button>
      </header>

      {isLoading ? (
        <ol className="space-y-4">
          {[0, 1, 2].map((i) => (
            <li key={i} className="selah-card p-4 md:p-5 space-y-3">
              <div className="flex items-center justify-between">
                <Skeleton className="h-5 w-24 rounded-full" />
                <Skeleton className="h-3 w-20" />
              </div>
              <Skeleton className="h-3 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
            </li>
          ))}
        </ol>
      ) : isError ? (
        <div className="selah-card p-6 text-center space-y-3">
          <p className="text-sm text-muted-foreground">We couldn't load your journal right now.</p>
          <button
            type="button"
            onClick={() => refetch()}
            className="rounded-full bg-gradient-cta px-4 py-1.5 text-xs font-medium text-primary-foreground shadow-soft"
          >
            Try again
          </button>
        </div>
      ) : data.length === 0 ? (
        <EmptyState title="Your journal is quiet." description="Saved verses, prayers, and reflections will appear here." action={{ label: "Begin", to: "/truth" }} />
      ) : (
        <ol className="space-y-4">
          {(data as Entry[]).map((e) => {
            const meta = KIND_META[e.kind] ?? KIND_META.reflection;
            const Icon = meta.icon;
            const mood = e.mood && (e.mood in MOOD_META) ? MOOD_META[e.mood as Mood] : null;
            return (
              <li key={e.id} className="selah-card p-4 md:p-5 space-y-3 animate-fade-up">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className={`inline-flex h-7 w-7 items-center justify-center rounded-xl ${meta.bg}`}>
                      <Icon className={`h-3.5 w-3.5 ${meta.color}`} />
                    </span>
                    <span className="text-[10px] uppercase tracking-[0.25em] text-muted-foreground">{meta.label}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    {mood && (
                      <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${mood.tint}`}>
                        <span>{mood.emoji}</span>{mood.label}
                      </span>
                    )}
                    <span className="text-xs text-muted-foreground">{format(new Date(e.created_at), "MMM d, yyyy")}</span>
                    <div className="relative" onClick={(ev) => ev.stopPropagation()}>
                      <button onClick={() => setOpenMenu(openMenu === e.id ? null : e.id)} aria-label="More" className="text-muted-foreground hover:text-foreground p-1 rounded-full hover:bg-accent">
                        <MoreVertical className="h-4 w-4" />
                      </button>
                      {openMenu === e.id && (
                        <div className="absolute right-0 top-8 z-10 selah-card p-1 min-w-[160px] text-sm">
                          <button onClick={() => { startEdit(e); setOpenMenu(null); }} className="w-full text-left px-3 py-2 rounded-xl hover:bg-accent flex items-center gap-2">
                            <Pencil className="h-3.5 w-3.5" /> Edit
                          </button>
                          <button onClick={() => { setConfirmDel(e.id); setOpenMenu(null); }} className="w-full text-left px-3 py-2 rounded-xl hover:bg-accent flex items-center gap-2 text-destructive">
                            <Trash2 className="h-3.5 w-3.5" /> Delete
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {(e.reference || e.verse_text) && (
                  <blockquote className={`rounded-2xl border-l-[3px] border-l-truth ${meta.bg} p-3 md:p-4`}>
                    {e.verse_text && (
                      <p className="text-[15px] leading-relaxed text-foreground/90 italic">"{e.verse_text}"</p>
                    )}
                    {e.reference && (
                      <p className="mt-2 text-[11px] uppercase tracking-[0.2em] text-truth">{e.reference}</p>
                    )}
                  </blockquote>
                )}

                {e.title && (
                  <h3 className="text-base font-semibold text-foreground leading-snug">{e.title}</h3>
                )}

                {e.body ? (
                  <p className="text-sm text-foreground whitespace-pre-wrap leading-relaxed">{e.body}</p>
                ) : e.kind === "saved_verse" ? (
                  <button onClick={() => startEdit(e)} className="text-xs text-muted-foreground italic hover:text-foreground">
                    + Add a reflection…
                  </button>
                ) : null}

                {e.tags?.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {e.tags.map((t) => (
                      <span key={t} className="rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">#{t}</span>
                    ))}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}

      {composing && (
        <ComposeDialog
          mode={composing.mode}
          entry={composing.entry}
          onClose={() => setComposing(null)}
          onSaved={() => {
            setComposing(null);
            qc.invalidateQueries({ queryKey: ["journal"] });
            qc.invalidateQueries({ queryKey: ["my-stats"] });
          }}
          create={create}
          update={update}
        />
      )}

      {confirmDel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/20 backdrop-blur-sm" onClick={() => setConfirmDel(null)}>
          <div className="selah-card p-5 m-3 max-w-sm space-y-3" onClick={(ev) => ev.stopPropagation()}>
            <p className="text-sm">Delete this entry? This is permanent and cannot be recovered.</p>
            <div className="flex gap-2 justify-end">
              <button onClick={() => setConfirmDel(null)} className="rounded-full px-4 py-2 text-sm bg-card border border-border">Cancel</button>
              <button onClick={() => delMut.mutate(confirmDel)} disabled={delMut.isPending}
                className="rounded-full bg-destructive text-destructive-foreground px-4 py-2 text-sm disabled:opacity-50">
                {delMut.isPending ? "…" : "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ComposeDialog({
  mode, entry, onClose, onSaved, create, update,
}: {
  mode: "new" | "edit";
  entry?: Entry;
  onClose: () => void;
  onSaved: () => void;
  create: ReturnType<typeof useServerFn<typeof createJournalEntry>>;
  update: ReturnType<typeof useServerFn<typeof updateJournalEntry>>;
}) {
  const [kind, setKind] = useState<JournalKind>(entry?.kind ?? "reflection");
  const [title, setTitle] = useState(entry?.title ?? "");
  const [body, setBody] = useState(entry?.body ?? "");
  const [reference, setReference] = useState(entry?.reference ?? "");
  const [verseText, setVerseText] = useState(entry?.verse_text ?? "");
  const [mood, setMood] = useState<Mood | null>((entry?.mood as Mood) ?? null);
  const [tags, setTags] = useState<string[]>(entry?.tags ?? []);

  const isEdit = mode === "edit";
  const showVerseInputs = kind === "saved_verse";
  const hasVerse = !!(entry?.reference || entry?.verse_text);

  const saveMut = useMutation({
    mutationFn: async () => {
      if (isEdit && entry) {
        await update({ data: { id: entry.id, body: body.trim() || null, title: title.trim(), mood, tags } });
      } else {
        await create({ data: {
          kind,
          title: title.trim() || undefined,
          body: body.trim() || undefined,
          reference: showVerseInputs ? reference.trim() || undefined : undefined,
          verseText: showVerseInputs ? verseText.trim() || undefined : undefined,
          mood: mood ?? undefined,
          tags,
        }});
      }
    },
    onSuccess: () => { toast.success(isEdit ? "Updated." : "Saved."); onSaved(); },
    onError: (e: Error) => toast.error(e.message),
  });

  const canSave = isEdit
    ? true
    : (showVerseInputs ? (verseText.trim() || body.trim()) : body.trim());

  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-foreground/20 backdrop-blur-sm animate-fade-in" onClick={onClose}>
      <div className="w-full md:max-w-lg selah-card p-5 m-3 space-y-4 animate-fade-up max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-medium">{isEdit ? "Edit entry" : "New entry"}</h2>
          <button onClick={onClose} aria-label="Close"><X className="h-4 w-4" /></button>
        </div>

        {!isEdit && (
          <div className="flex flex-wrap gap-1.5">
            {KIND_OPTIONS.map((k) => {
              const active = kind === k.value;
              return (
                <button key={k.value} type="button" onClick={() => setKind(k.value)}
                  className={`rounded-full border px-3 py-1 text-xs ${active ? "border-transparent bg-foreground text-background shadow-soft" : "border-border bg-background/60 text-muted-foreground hover:text-foreground"}`}>
                  {k.label}
                </button>
              );
            })}
          </div>
        )}

        {isEdit && hasVerse && (
          <blockquote className="rounded-2xl border-l-[3px] border-l-truth bg-truth/10 p-3">
            {entry?.verse_text && <p className="text-sm italic text-foreground/85">"{entry.verse_text}"</p>}
            {entry?.reference && <p className="mt-1 text-[11px] uppercase tracking-[0.2em] text-truth">{entry.reference}</p>}
          </blockquote>
        )}

        {!isEdit && showVerseInputs && (
          <div className="space-y-2">
            <input value={reference} onChange={(e) => setReference(e.target.value)} placeholder="Reference (e.g. Psalm 23:4)" maxLength={120}
              className="w-full rounded-2xl border border-border bg-background/60 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring" />
            <textarea value={verseText} onChange={(e) => setVerseText(e.target.value)} rows={3} maxLength={2000}
              placeholder="Verse text…"
              className="w-full rounded-2xl border border-border bg-background/60 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring resize-none" />
          </div>
        )}

        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Title (optional)" maxLength={120}
          className="w-full rounded-2xl border border-border bg-background/60 p-3 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-ring" />

        <textarea autoFocus value={body} onChange={(e) => setBody(e.target.value)} rows={6} maxLength={4000}
          placeholder={kind === "saved_verse" ? "Your reflection on this verse (optional)…" : kind === "prayer" ? "What are you bringing to God?" : kind === "answered_prayer" ? "How did God answer?" : "Write what's on your heart…"}
          className="w-full rounded-2xl border border-border bg-background/60 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring resize-none" />

        <div className="space-y-2">
          <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Mood</p>
          <MoodPicker value={mood} onChange={setMood} />
        </div>

        <div className="space-y-2">
          <p className="text-[10px] uppercase tracking-[0.2em] text-muted-foreground">Tags</p>
          <TagsEditor value={tags} onChange={setTags} suggestions={kind === "saved_verse" ? ["scripture"] : kind === "answered_prayer" ? ["answered"] : []} />
        </div>

        <div className="flex flex-wrap gap-2 justify-end pt-2">
          <button onClick={onClose} className="rounded-full px-4 py-2 text-sm bg-card border border-border hover:bg-accent">Cancel</button>
          <button onClick={() => saveMut.mutate()} disabled={!canSave || saveMut.isPending}
            className="rounded-full bg-gradient-cta px-4 py-2 text-sm font-medium text-primary-foreground shadow-soft disabled:opacity-50">
            {saveMut.isPending ? "…" : isEdit ? "Save changes" : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}
