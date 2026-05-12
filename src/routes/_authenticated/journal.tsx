import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { listJournal, createJournalEntry, updateJournalEntry, deleteJournalEntry } from "@/lib/journal.functions";
import { EmptyState } from "@/components/EmptyState";
import { format } from "date-fns";
import { useState, useEffect } from "react";
import { BookOpen, HandHeart, Sparkles, CheckCircle2, MoreVertical, Pencil, Trash2, Plus, X } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/journal")({
  component: JournalPage,
});

const KIND_META: Record<string, { label: string; icon: typeof BookOpen; color: string }> = {
  reflection: { label: "Reflection", icon: HandHeart, color: "text-prayer" },
  saved_verse: { label: "Saved verse", icon: Sparkles, color: "text-truth" },
  answered_prayer: { label: "Answered prayer", icon: CheckCircle2, color: "text-success" },
};

const DRAFT_KEY = "selah:journal-draft";

function JournalPage() {
  const list = useServerFn(listJournal);
  const create = useServerFn(createJournalEntry);
  const update = useServerFn(updateJournalEntry);
  const del = useServerFn(deleteJournalEntry);
  const qc = useQueryClient();
  const { data = [], isLoading } = useQuery({ queryKey: ["journal"], queryFn: () => list() });

  const [composing, setComposing] = useState(false);
  const [body, setBody] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [openMenu, setOpenMenu] = useState<string | null>(null);
  const [confirmDel, setConfirmDel] = useState<string | null>(null);

  // Restore draft
  useEffect(() => {
    if (typeof window === "undefined") return;
    const draft = localStorage.getItem(DRAFT_KEY);
    if (draft && !composing) {
      // Don't auto-open, but offer
    }
  }, [composing]);

  function startNew() {
    const draft = typeof window !== "undefined" ? localStorage.getItem(DRAFT_KEY) : null;
    setBody(draft ?? "");
    setEditingId(null);
    setComposing(true);
  }

  function startEdit(entry: { id: string; body: string }) {
    setBody(entry.body);
    setEditingId(entry.id);
    setComposing(true);
  }

  function closeCompose() {
    if (body.trim() && !editingId) {
      const keep = confirm("Save as draft? Cancel to discard.");
      if (keep) localStorage.setItem(DRAFT_KEY, body);
      else localStorage.removeItem(DRAFT_KEY);
    }
    setComposing(false);
    setBody("");
    setEditingId(null);
  }

  const saveMut = useMutation({
    mutationFn: async () => {
      if (editingId) await update({ data: { id: editingId, body: body.trim() } });
      else await create({ data: { body: body.trim() } });
    },
    onSuccess: () => {
      toast.success(editingId ? "Updated." : "Saved.");
      localStorage.removeItem(DRAFT_KEY);
      setComposing(false); setBody(""); setEditingId(null);
      qc.invalidateQueries({ queryKey: ["journal"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const delMut = useMutation({
    mutationFn: (id: string) => del({ data: { id } }),
    onSuccess: () => { toast.success("Deleted."); setConfirmDel(null); qc.invalidateQueries({ queryKey: ["journal"] }); },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="mx-auto max-w-3xl px-5 py-10 pb-32 md:px-8 space-y-8 animate-fade-in">
      <header className="flex items-start justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full bg-[var(--gradient-journal)] px-3 py-1 text-xs font-medium uppercase tracking-wider text-primary-foreground shadow-soft">
            <BookOpen className="h-3 w-3" /> Journal
          </span>
          <h1 className="mt-4 text-3xl font-semibold md:text-[42px]">A quiet record of grace.</h1>
        </div>
        <button onClick={startNew} className="inline-flex items-center gap-1.5 rounded-full bg-[var(--gradient-cta)] px-4 py-2 text-sm font-medium text-primary-foreground shadow-soft active:scale-[0.97]">
          <Plus className="h-3.5 w-3.5" /> New
        </button>
      </header>

      {isLoading ? (
        <p className="text-sm text-muted-foreground py-12 text-center">…</p>
      ) : data.length === 0 ? (
        <EmptyState title="Your journal is quiet." description="Saved verses, prayers, and reflections will appear here." action={{ label: "Begin", to: "/truth" }} />
      ) : (
        <ol className="space-y-4">
          {data.map(e => {
            const meta = KIND_META[e.kind] ?? KIND_META.reflection;
            const Icon = meta.icon;
            return (
              <li key={e.id} className="selah-card p-4 md:p-5 space-y-2 animate-fade-up">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Icon className={`h-3.5 w-3.5 ${meta.color}`} />
                    <span className="text-[10px] uppercase tracking-[0.25em] text-muted-foreground">{meta.label}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">{format(new Date(e.created_at), "MMM d, yyyy")}</span>
                    <div className="relative">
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
                <p className="text-sm text-foreground whitespace-pre-wrap leading-relaxed">{e.body}</p>
              </li>
            );
          })}
        </ol>
      )}

      {composing && (
        <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-foreground/20 backdrop-blur-sm animate-fade-in" onClick={closeCompose}>
          <div className="w-full md:max-w-lg selah-card p-5 m-3 space-y-3 animate-fade-up" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-medium">{editingId ? "Edit entry" : "New entry"}</h2>
              <button onClick={closeCompose} aria-label="Close"><X className="h-4 w-4" /></button>
            </div>
            <textarea autoFocus value={body} onChange={e => setBody(e.target.value)} rows={8} maxLength={4000}
              placeholder="Write what's on your heart…"
              className="w-full rounded-2xl border border-border bg-background/60 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring resize-none"
            />
            <div className="flex flex-wrap gap-2 justify-end">
              <button onClick={closeCompose} className="rounded-full px-4 py-2 text-sm bg-card border border-border hover:bg-accent">Cancel</button>
              <button onClick={() => saveMut.mutate()} disabled={!body.trim() || saveMut.isPending}
                className="rounded-full bg-[var(--gradient-cta)] px-4 py-2 text-sm font-medium text-primary-foreground shadow-soft disabled:opacity-50">
                {saveMut.isPending ? "…" : editingId ? "Save changes" : "Save"}
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmDel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/20 backdrop-blur-sm" onClick={() => setConfirmDel(null)}>
          <div className="selah-card p-5 m-3 max-w-sm space-y-3" onClick={e => e.stopPropagation()}>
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
