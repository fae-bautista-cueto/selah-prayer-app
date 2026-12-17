import { useEffect, useMemo, useRef, useState } from "react";
import { BookOpen, Check, ChevronDown, Search, X } from "lucide-react";
import type { DiscoverTranslation } from "@/lib/discover.functions";
import { useLockBodyScroll } from "@/hooks/use-lock-body-scroll";
import { useAppLanguage } from "@/hooks/use-app-language";
import { cn } from "@/lib/utils";

const LANGUAGE_BADGE: Record<string, string> = {
  en: "EN",
  fin: "FI",
  tgl: "TL",
  swe: "SV",
  deu: "DE",
  spa: "ES",
  fra: "FR",
  ita: "IT",
  cmn: "ZH",
  kor: "KO",
};

type TriggerProps = {
  translations: DiscoverTranslation[];
  selectedId: string;
  onClick: () => void;
  disabled?: boolean;
  loading?: boolean;
  compact?: boolean;
  className?: string;
};

/**
 * Clean, non-clipping "Language · Bible Translation" trigger button.
 */
export function BibleVersionPickerButton({
  translations,
  selectedId,
  onClick,
  disabled,
  loading,
  compact = false,
  className,
}: TriggerProps) {
  const { t } = useAppLanguage();

  const active = useMemo(
    () =>
      translations.find((tr) => tr.id === selectedId) ??
      translations.find((tr) => tr.id === "web") ??
      translations[0],
    [translations, selectedId],
  );

  const langTag = active ? (LANGUAGE_BADGE[active.language] ?? active.language.toUpperCase()) : "EN";
  const badge = active?.shortName || selectedId.toUpperCase();
  const fullName = active?.name ?? "World English Bible";

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || loading}
      aria-label={`${t.truth.bibleVersion}: ${langTag} ${badge} ${fullName}`}
      className={cn(
        "inline-flex min-h-10 min-w-0 max-w-full items-center gap-2 rounded-full border border-border/85 bg-card px-3 py-1.5 text-left text-xs font-medium text-foreground shadow-2xs transition hover:border-primary/45 hover:bg-secondary/40 active:scale-[0.99] disabled:opacity-60",
        className,
      )}
    >
      <BookOpen className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
      <span className="shrink-0 font-mono text-[11px] font-semibold tracking-wide text-primary">
        {loading ? "…" : `${langTag} · ${badge}`}
      </span>
      {!compact && (
        <span className="min-w-0 flex-1 truncate text-xs text-foreground/90">
          {loading ? t.truth.loadingVersions : fullName}
        </span>
      )}
      <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
    </button>
  );
}

type SheetProps = {
  open: boolean;
  translations: DiscoverTranslation[];
  selectedId: string;
  onSelect: (translationId: string) => void;
  onClose: () => void;
};

type LanguageGroup = {
  code: string;
  englishName: string;
  nativeName: string;
  count: number;
};

/**
 * Two-step "Language → Bible Translation" bottom sheet (centered dialog on desktop)
 * across the 10 curated live Bible API languages.
 */
export function BibleVersionSheet({
  open,
  translations,
  selectedId,
  onSelect,
  onClose,
}: SheetProps) {
  const { t } = useAppLanguage();
  const [query, setQuery] = useState("");
  const [selectedLang, setSelectedLang] = useState<string>("en");
  const inputRef = useRef<HTMLInputElement | null>(null);

  useLockBodyScroll(open);

  const languages = useMemo<LanguageGroup[]>(() => {
    const map = new Map<string, LanguageGroup>();
    for (const tr of translations) {
      const existing = map.get(tr.language);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(tr.language, {
          code: tr.language,
          englishName: tr.languageName,
          nativeName: tr.nativeLanguageName || tr.languageName,
          count: 1,
        });
      }
    }
    return Array.from(map.values());
  }, [translations]);

  useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }
    const active = translations.find((tr) => tr.id === selectedId);
    setSelectedLang(active?.language ?? languages[0]?.code ?? "en");
  }, [open, selectedId, translations, languages]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const isSearching = query.trim().length > 0;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q) {
      const tokens = q.split(/\s+/).filter(Boolean);
      const matches = translations.filter((tr) => {
        const hay =
          `${tr.shortName} ${tr.id} ${tr.name} ${tr.languageName} ${tr.nativeLanguageName} ${tr.language} ${tr.description}`.toLowerCase();
        return tokens.every((tok) => hay.includes(tok));
      });
      return matches.sort((a, b) => {
        const aExact = a.shortName.toLowerCase() === q || a.id.toLowerCase() === q ? 0 : 1;
        const bExact = b.shortName.toLowerCase() === q || b.id.toLowerCase() === q ? 0 : 1;
        if (aExact !== bExact) return aExact - bExact;
        const aPrefix =
          a.shortName.toLowerCase().startsWith(q) || a.name.toLowerCase().startsWith(q) ? 0 : 1;
        const bPrefix =
          b.shortName.toLowerCase().startsWith(q) || b.name.toLowerCase().startsWith(q) ? 0 : 1;
        return aPrefix - bPrefix;
      });
    }

    return translations.filter((tr) => tr.language === selectedLang);
  }, [translations, query, selectedLang]);

  const activeLangGroup = useMemo(
    () => languages.find((l) => l.code === selectedLang) ?? languages[0],
    [languages, selectedLang],
  );

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t.versionSheet.title}
      className="fixed inset-0 z-[75] flex items-end justify-center bg-foreground/45 backdrop-blur-xs md:items-center md:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-t-3xl border border-border/90 bg-background shadow-2xl md:max-h-[82dvh] md:max-w-lg md:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-border/70 px-5 pt-4 pb-3">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-foreground sm:text-base">
              {t.versionSheet.title}
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {t.versionSheet.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="-mr-1.5 -mt-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted-foreground transition hover:bg-secondary hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Search + Step 1: 10 Curated Languages */}
        <div className="space-y-3 border-b border-border/60 bg-secondary/20 px-4 py-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              ref={inputRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.versionSheet.searchPlaceholder}
              aria-label={t.versionSheet.searchPlaceholder}
              className={cn(
                "min-h-11 w-full rounded-full border border-border bg-card py-2 pl-10 text-sm text-foreground placeholder:text-muted-foreground/75 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15",
                query ? "pr-10" : "pr-4",
              )}
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  inputRef.current?.focus();
                }}
                aria-label="Clear search"
                className="absolute top-1/2 right-1.5 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {!isSearching && (
            <div className="space-y-2">
              <div className="flex items-center justify-between px-0.5">
                <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
                  {t.versionSheet.stepLanguage}
                </p>
                <span className="text-[11px] text-muted-foreground tabular-nums">
                  {languages.length} / 10
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {languages.map((langGroup) => {
                  const active = langGroup.code === selectedLang;
                  const showSub =
                    langGroup.nativeName.toLowerCase() !== langGroup.englishName.toLowerCase();
                  return (
                    <button
                      key={langGroup.code}
                      type="button"
                      onClick={() => setSelectedLang(langGroup.code)}
                      className={cn(
                        "inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition active:scale-[0.98]",
                        active
                          ? "border-primary bg-primary text-primary-foreground shadow-2xs"
                          : "border-border/80 bg-card text-foreground/85 hover:border-primary/40 hover:bg-secondary/50",
                      )}
                    >
                      <span>{langGroup.nativeName}</span>
                      {showSub && (
                        <span
                          className={cn(
                            "text-[11px]",
                            active ? "text-primary-foreground/80" : "text-muted-foreground",
                          )}
                        >
                          {langGroup.englishName}
                        </span>
                      )}
                      <span
                        className={cn(
                          "font-mono text-[10px] tabular-nums",
                          active ? "text-primary-foreground/80" : "text-muted-foreground",
                        )}
                      >
                        {langGroup.count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Step 2: Verified Bible Translations in chosen language */}
        <div className="flex-1 overflow-y-auto overscroll-contain px-3 py-2.5 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <div className="flex items-center justify-between px-2 pb-2">
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
              {isSearching
                ? t.versionSheet.searchResults
                : `${t.versionSheet.stepTranslation} · ${activeLangGroup?.nativeName ?? ""}`}
            </p>
            <span className="text-[11px] text-muted-foreground tabular-nums">
              {filtered.length} {t.versionSheet.versionsIn}
            </span>
          </div>

          {filtered.length === 0 ? (
            <div className="px-4 py-10 text-center space-y-2">
              <p className="text-sm font-medium text-foreground">
                {t.versionSheet.noMatchPrefix} “{query}”
              </p>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {t.versionSheet.noMatchHint}
              </p>
            </div>
          ) : (
            <ul className="space-y-1">
              {filtered.map((tr) => {
                const isSelected = tr.id === selectedId;
                return (
                  <li key={tr.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelect(tr.id);
                        onClose();
                      }}
                      className={cn(
                        "flex w-full min-h-12 items-start justify-between gap-3 rounded-2xl px-3.5 py-2.5 text-left transition",
                        isSelected
                          ? "bg-primary/10 ring-1 ring-primary/30"
                          : "hover:bg-secondary/60 active:bg-secondary",
                      )}
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex shrink-0 items-center rounded-md border border-border/80 bg-card px-1.5 py-0.5 font-mono text-[11px] font-semibold tracking-wide text-primary">
                            {tr.shortName}
                          </span>
                          <span className="text-sm font-medium text-foreground">{tr.name}</span>
                        </div>
                        <p className="text-xs leading-snug text-muted-foreground">
                          {isSearching && (
                            <span className="font-medium text-foreground/75">
                              {tr.nativeLanguageName} ·{" "}
                            </span>
                          )}
                          {tr.description}
                        </p>
                      </div>
                      {isSelected && (
                        <span className="mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground">
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
