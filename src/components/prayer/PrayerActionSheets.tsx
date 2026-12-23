import { useEffect, useState } from "react";
import { Bell, BellOff, Handshake, Lock, ShieldCheck, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { categoryColor } from "@/lib/mapStyle";
import { useLockBodyScroll } from "@/hooks/use-lock-body-scroll";
import { useAppLanguage } from "@/hooks/use-app-language";
import { translateCategory } from "@/lib/i18n";

export const PRAYER_CATEGORIES = [
  "Anxiety",
  "Family",
  "Faith",
  "Healing",
  "Provision",
  "Direction",
] as const;

function SheetBackdrop({
  onClose,
  children,
  labelledBy,
}: {
  onClose: () => void;
  children: React.ReactNode;
  labelledBy: string;
}) {
  useLockBodyScroll(true);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end md:items-center justify-center bg-foreground/35 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        className="max-h-[88dvh] overflow-y-auto overscroll-contain w-full md:max-w-md rounded-t-3xl md:rounded-3xl border border-border/90 bg-background p-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] md:p-6 md:m-3 space-y-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto h-1 w-10 rounded-full bg-border md:hidden" aria-hidden="true" />
        {children}
      </div>
    </div>
  );
}

/** One-way encouragement sheet with quick presets, reactions, and optional custom short note. */
export function EncourageSheet({
  open,
  busy,
  onClose,
  onSend,
}: {
  open: boolean;
  busy: boolean;
  onClose: () => void;
  onSend: (body: string) => void;
}) {
  const { t } = useAppLanguage();
  const [customNote, setCustomNote] = useState("");

  useEffect(() => {
    if (!open) setCustomNote("");
  }, [open]);

  if (!open) return null;

  return (
    <SheetBackdrop onClose={onClose} labelledBy="encourage-sheet-title">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
            {t.prayerSheets.encourageEyebrow}
          </p>
          <h2 id="encourage-sheet-title" className="mt-0.5 text-sm sm:text-base font-semibold text-foreground">
            {t.prayerSheets.encourageTitle}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="-mr-1.5 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <p className="text-xs leading-relaxed text-muted-foreground">
        {t.prayerSheets.encourageDesc}
      </p>

      <div className="space-y-2">
        {t.prayerSheets.encouragePresets.map((preset) => (
          <button
            key={preset}
            type="button"
            disabled={busy}
            onClick={() => onSend(preset)}
            className="flex min-h-11 w-full items-center justify-between rounded-2xl border border-border bg-background/70 px-4 py-2.5 text-left text-sm font-medium text-foreground transition-colors hover:border-primary/35 hover:bg-accent/60 active:scale-[0.99] disabled:opacity-50"
          >
            <span>{preset}</span>
          </button>
        ))}
      </div>

      <div className="flex items-center gap-2 pt-0.5">
        <span className="text-xs text-muted-foreground">{t.prayerSheets.orReact}</span>
        <div className="flex items-center gap-1.5">
          {t.prayerSheets.quickReactions.map((item) => (
            <button
              key={item.emoji}
              type="button"
              disabled={busy}
              aria-label={item.label}
              onClick={() => onSend(item.label)}
              className="flex h-11 w-11 items-center justify-center rounded-full border border-border bg-card text-lg transition-transform hover:scale-105 hover:border-primary/40 active:scale-95 disabled:opacity-50"
            >
              {item.emoji}
            </button>
          ))}
        </div>
      </div>

      <div className="border-t border-border/70 pt-3 space-y-2.5">
        <textarea
          rows={2}
          maxLength={500}
          value={customNote}
          onChange={(e) => setCustomNote(e.target.value)}
          placeholder={t.prayerSheets.encouragePlaceholder}
          className="w-full rounded-2xl border border-border bg-card p-3 text-sm leading-relaxed text-foreground placeholder:text-muted-foreground/75 focus:outline-none focus:ring-2 focus:ring-ring resize-none"
        />
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-11 rounded-full border border-border bg-card px-4 py-2 text-sm font-medium hover:bg-accent"
          >
            {t.profile.cancel}
          </button>
          <button
            type="button"
            onClick={() => onSend(customNote.trim())}
            disabled={!customNote.trim() || busy}
            className="min-h-11 rounded-full bg-gradient-cta px-5 py-2 text-sm font-medium text-primary-foreground shadow-soft disabled:opacity-50"
          >
            {busy ? t.profile.sending : t.prayerSheets.sendNote}
          </button>
        </div>
      </div>
    </SheetBackdrop>
  );
}

/** Commit-to-pray duration & daily reminder sheet that saves a request to the user's prayer list. */
export function CommitPrayerSheet({
  open,
  busy,
  initialDays,
  initialReminder,
  isAlreadyCommitted,
  onClose,
  onCommit,
  onRemove,
}: {
  open: boolean;
  busy: boolean;
  initialDays?: 1 | 3 | 7;
  initialReminder?: boolean;
  isAlreadyCommitted?: boolean;
  onClose: () => void;
  onCommit: (days: 1 | 3 | 7, dailyReminder: boolean) => void;
  onRemove?: () => void;
}) {
  const { t } = useAppLanguage();
  const [days, setDays] = useState<1 | 3 | 7>(initialDays ?? 3);
  const [dailyReminder, setDailyReminder] = useState<boolean>(initialReminder ?? true);

  useEffect(() => {
    if (open) {
      setDays(initialDays ?? 3);
      setDailyReminder(initialReminder ?? true);
    }
  }, [open, initialDays, initialReminder]);

  if (!open) return null;

  return (
    <SheetBackdrop onClose={onClose} labelledBy="commit-sheet-title">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
            {t.prayerSheets.commitEyebrow}
          </p>
          <h2 id="commit-sheet-title" className="mt-0.5 text-sm sm:text-base font-semibold text-foreground">
            {t.prayerSheets.commitTitle}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="-mr-1.5 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <p className="text-sm leading-relaxed text-muted-foreground">
        {t.prayerSheets.commitDesc}
      </p>

      <div className="grid grid-cols-3 gap-2.5" role="group" aria-label="Commitment duration">
        {([1, 3, 7] as const).map((d) => {
          const active = days === d;
          return (
            <button
              key={d}
              type="button"
              onClick={() => setDays(d)}
              aria-pressed={active}
              className={cn(
                "min-h-12 rounded-2xl border text-sm font-semibold tabular-nums transition-all active:scale-[0.98]",
                active
                  ? "border-primary bg-primary/10 text-primary shadow-soft"
                  : "border-border bg-background/70 text-foreground hover:border-primary/40",
              )}
            >
              {d}{t.prayerSheets.daySuffix}
            </button>
          );
        })}
      </div>

      <button
        type="button"
        onClick={() => setDailyReminder((v) => !v)}
        aria-pressed={dailyReminder}
        className="flex min-h-11 w-full items-center justify-between gap-3 rounded-2xl border border-border/80 bg-background/60 px-4 py-2.5 text-left text-sm transition-colors hover:bg-accent/50"
      >
        <span className="inline-flex items-center gap-2 font-medium text-foreground">
          {dailyReminder ? (
            <Bell className="h-4 w-4 text-success" />
          ) : (
            <BellOff className="h-4 w-4 text-muted-foreground" />
          )}
          {dailyReminder ? t.prayerSheets.dailyReminderOn : t.prayerSheets.dailyReminderOff}
        </span>
        <span className="text-xs text-muted-foreground">
          {dailyReminder ? t.prayerSheets.tapToTurnOff : t.prayerSheets.tapToTurnOn}
        </span>
      </button>

      <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
        {isAlreadyCommitted && onRemove && (
          <button
            type="button"
            disabled={busy}
            onClick={onRemove}
            className="min-h-11 rounded-full border border-border bg-card px-4 py-2 text-sm font-medium text-destructive hover:bg-destructive/5 sm:mr-auto"
          >
            {t.prayerSheets.removeFromList}
          </button>
        )}
        <button
          type="button"
          onClick={onClose}
          className="min-h-11 rounded-full border border-border bg-card px-4 py-2 text-sm font-medium hover:bg-accent"
        >
          {t.profile.cancel}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => onCommit(days, dailyReminder)}
          className="min-h-11 rounded-full bg-gradient-prayer px-5 py-2 text-sm font-medium text-primary-foreground shadow-soft disabled:opacity-50"
        >
          {busy
            ? t.prayerSheets.saving
            : isAlreadyCommitted
              ? `${t.prayerSheets.updateBtn} (${days}${t.prayerSheets.daySuffix})`
              : `${t.prayerSheets.commitBtn} ${days}${t.prayerSheets.daySuffix}`}
        </button>
      </div>
    </SheetBackdrop>
  );
}

/** Mutual opt-in connection request sheet shown when a poster marks their prayer Open to connecting. */
export function ConnectRequestSheet({
  open,
  busy,
  prayerPreview,
  onClose,
  onConfirm,
}: {
  open: boolean;
  busy: boolean;
  prayerPreview?: string;
  onClose: () => void;
  onConfirm: (note?: string) => void;
}) {
  const { t } = useAppLanguage();
  const [note, setNote] = useState("");

  useEffect(() => {
    if (!open) setNote("");
  }, [open]);

  if (!open) return null;

  return (
    <SheetBackdrop onClose={onClose} labelledBy="connect-sheet-title">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
            {t.prayerSheets.connectEyebrow}
          </p>
          <h2 id="connect-sheet-title" className="mt-0.5 text-sm sm:text-base font-semibold text-foreground">
            {t.prayerSheets.connectTitle}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="-mr-1.5 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <p className="text-sm leading-relaxed text-muted-foreground">
        {t.prayerSheets.connectDesc}
      </p>

      {prayerPreview && (
        <div className="rounded-2xl border border-border/70 bg-secondary/40 px-3.5 py-2.5 text-xs leading-relaxed text-muted-foreground">
          <span className="line-clamp-2 italic">&ldquo;{prayerPreview}&rdquo;</span>
        </div>
      )}

      <div className="space-y-1.5">
        <label htmlFor="connect-intro-note" className="text-xs font-medium text-muted-foreground">
          Optional short note
        </label>
        <textarea
          id="connect-intro-note"
          rows={2}
          maxLength={300}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="e.g., Praying alongside you for this…"
          className="w-full rounded-2xl border border-border bg-card p-3 text-base sm:text-sm leading-relaxed text-foreground placeholder:text-muted-foreground/75 focus:outline-none focus:ring-2 focus:ring-ring resize-none"
        />
      </div>

      <ul className="space-y-2.5 rounded-2xl border border-border/70 bg-background/60 p-3.5 text-xs leading-relaxed text-muted-foreground">
        <li className="flex items-start gap-2.5">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <span>{t.prayerSheets.connectBullet1}</span>
        </li>
        <li className="flex items-start gap-2.5">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <span>{t.prayerSheets.connectBullet2}</span>
        </li>
      </ul>

      <div className="space-y-2 pt-1">
        <button
          type="button"
          disabled={busy}
          onClick={() => onConfirm(note.trim() || undefined)}
          className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-amber-600 px-5 py-2.5 text-sm font-medium text-white shadow-soft transition-colors hover:bg-amber-700 disabled:opacity-50"
        >
          <Handshake className="h-4 w-4" />
          {busy ? t.prayerSheets.sendingRequest : t.prayerSheets.sendConnectRequest}
        </button>
        <p className="text-center text-xs text-muted-foreground">
          {t.prayerSheets.stayAnonymous}
        </p>
      </div>
    </SheetBackdrop>
  );
}

/** Edit sheet for a user's own open prayer request. */
export function EditPrayerSheet({
  open,
  busy,
  initialMessage,
  initialCategory,
  initialOpenToConnect,
  isAnonymous,
  canEditOpenToConnect,
  onClose,
  onSave,
}: {
  open: boolean;
  busy: boolean;
  initialMessage: string;
  initialCategory: string;
  initialOpenToConnect: boolean;
  isAnonymous: boolean;
  canEditOpenToConnect: boolean;
  onClose: () => void;
  onSave: (patch: { message: string; category: string; openToConnect: boolean }) => void;
}) {
  const { t } = useAppLanguage();
  const [message, setMessage] = useState(initialMessage);
  const [category, setCategory] = useState(initialCategory);
  const [openToConnect, setOpenToConnect] = useState(initialOpenToConnect);

  useEffect(() => {
    if (open) {
      setMessage(initialMessage);
      setCategory(initialCategory);
      setOpenToConnect(initialOpenToConnect);
    }
  }, [open, initialMessage, initialCategory, initialOpenToConnect]);

  if (!open) return null;

  return (
    <SheetBackdrop onClose={onClose} labelledBy="edit-prayer-title">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
            {t.prayerBoard.yourPrayer}
          </p>
          <h2 id="edit-prayer-title" className="mt-0.5 text-sm sm:text-base font-semibold text-foreground">
            {t.prayerSheets.editTitle}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="-mr-1.5 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="space-y-1.5">
        <textarea
          rows={4}
          maxLength={1000}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          className="w-full rounded-2xl border border-border bg-card p-3.5 text-sm leading-relaxed text-foreground focus:outline-none focus:ring-2 focus:ring-ring resize-none"
        />
        <p className="text-right text-xs tabular-nums text-muted-foreground">
          {message.length}/1000
        </p>
      </div>

      <div className="space-y-2">
        <p className="text-xs font-medium text-muted-foreground">{t.prayerBoard.topic}</p>
        <div className="flex flex-wrap gap-2">
          {PRAYER_CATEGORIES.map((c) => {
            const active = category === c;
            const color = categoryColor(c);
            return (
              <button
                key={c}
                type="button"
                onClick={() => setCategory(active ? "" : c)}
                aria-pressed={active}
                style={
                  active ? { backgroundColor: color, borderColor: color, color: "#fff" } : undefined
                }
                className={cn(
                  "inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-all",
                  !active && "border-border bg-card text-foreground hover:border-primary/40",
                )}
              >
                {!active && (
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: color }} />
                )}
                {translateCategory(t, c)}
              </button>
            );
          })}
        </div>
      </div>

      {canEditOpenToConnect && !isAnonymous && (
        <label className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-2xl border border-border/80 bg-background/50 px-3.5 py-2.5 text-sm">
          <div>
            <span className="font-medium text-foreground">{t.prayerBoard.openToConnecting}</span>
            <p className="text-xs text-muted-foreground">
              {t.prayerBoard.openToConnectingSub}
            </p>
          </div>
          <input
            type="checkbox"
            checked={openToConnect}
            onChange={(e) => setOpenToConnect(e.target.checked)}
            className="h-5 w-5 rounded border-border accent-primary"
          />
        </label>
      )}

      <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={onClose}
          className="min-h-11 rounded-full border border-border bg-card px-5 py-2 text-sm font-medium hover:bg-accent"
        >
          {t.profile.cancel}
        </button>
        <button
          type="button"
          disabled={!message.trim() || busy}
          onClick={() =>
            onSave({
              message: message.trim(),
              category,
              openToConnect: isAnonymous ? false : openToConnect,
            })
          }
          className="min-h-11 rounded-full bg-gradient-prayer px-5 py-2 text-sm font-medium text-primary-foreground shadow-soft disabled:opacity-50"
        >
          {busy ? t.prayerSheets.saving : t.prayerSheets.saveChanges}
        </button>
      </div>
    </SheetBackdrop>
  );
}
