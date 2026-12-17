import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Crosshair, EyeOff, Globe2, LocateFixed, MapPin, Search, X } from "lucide-react";
import type { Region } from "@/lib/regions";
import { cn } from "@/lib/utils";
import { useLockBodyScroll } from "@/hooks/use-lock-body-scroll";
import { useAppLanguage } from "@/hooks/use-app-language";

const POPULAR_CODES = [
  "US",
  "PH",
  "GB",
  "CA",
  "AU",
  "SG",
  "KR",
  "BR",
  "NG",
  "KE",
  "IN",
  "DE",
];

type Props = {
  open: boolean;
  countries: Region[];
  /** Country names that already have prayers on the map */
  activeCountries?: string[];
  currentLabel?: string | null;
  locating?: boolean;
  onClose: () => void;
  onSelectRegion: (region: Region) => void;
  onUseGPS: () => void;
  onPickOnMap: () => void;
  onClearLocation: () => void;
};

export function LocationPickerSheet({
  open,
  countries,
  activeCountries = [],
  currentLabel = null,
  locating = false,
  onClose,
  onSelectRegion,
  onUseGPS,
  onPickOnMap,
  onClearLocation,
}: Props) {
  const { t } = useAppLanguage();
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);

  useLockBodyScroll(open);

  useEffect(() => {
    if (!open) {
      setQuery("");
      return;
    }
    function onKey(ev: KeyboardEvent) {
      if (ev.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const trimmed = query.trim().toLowerCase();

  const quickRegions = useMemo(() => {
    const byName = new Map(countries.map((c) => [c.name.toLowerCase(), c]));
    const byCode = new Map(countries.map((c) => [c.code.toUpperCase(), c]));
    const seen = new Set<string>();
    const list: Region[] = [];

    for (const name of activeCountries) {
      const hit = byName.get(name.toLowerCase());
      if (hit && !seen.has(hit.code)) {
        seen.add(hit.code);
        list.push(hit);
      }
    }
    for (const code of POPULAR_CODES) {
      const hit = byCode.get(code);
      if (hit && !seen.has(hit.code)) {
        seen.add(hit.code);
        list.push(hit);
      }
    }
    return list.slice(0, 12);
  }, [countries, activeCountries]);

  const searchResults = useMemo(() => {
    if (!trimmed) return [];
    const starts: Region[] = [];
    const contains: Region[] = [];
    for (const r of countries) {
      const nameLower = r.name.toLowerCase();
      const codeLower = r.code.toLowerCase();
      if (nameLower.startsWith(trimmed) || codeLower === trimmed) {
        starts.push(r);
      } else if (nameLower.includes(trimmed)) {
        contains.push(r);
      }
    }
    return [...starts, ...contains].slice(0, 40);
  }, [countries, trimmed]);

  if (!open) return null;

  const displayedList = trimmed ? searchResults : quickRegions;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end md:items-center justify-center bg-foreground/35 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Choose where you're praying from"
        className="flex max-h-[88dvh] w-full flex-col rounded-t-3xl border border-border/90 bg-background shadow-2xl md:max-w-md md:rounded-3xl md:m-3 pb-[max(1rem,env(safe-area-inset-bottom))]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 px-5 pt-3 pb-3 border-b border-border/70 space-y-3">
          <div className="mx-auto h-1 w-10 rounded-full bg-border md:hidden" aria-hidden="true" />
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
                {t.locationPicker.eyebrow}
              </p>
              <h3 className="mt-0.5 text-sm sm:text-base font-semibold text-foreground">
                {t.locationPicker.title}
              </h3>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {t.locationPicker.subtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close location picker"
              className="-mr-1.5 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-secondary hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Primary tactile location shortcuts (no long dropdown) */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onPickOnMap();
              }}
              className="flex min-h-12 items-center gap-2.5 rounded-2xl border border-primary/30 bg-primary/10 px-3.5 py-2.5 text-left transition hover:bg-primary/15 active:scale-[0.98]"
            >
              <Crosshair className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-foreground leading-tight">
                  {t.locationPicker.dropOnMap}
                </p>
                <p className="text-[11px] text-muted-foreground truncate">
                  {t.locationPicker.tapAnyCountry}
                </p>
              </div>
            </button>
            <button
              type="button"
              disabled={locating}
              onClick={onUseGPS}
              className="flex min-h-12 items-center gap-2.5 rounded-2xl border border-border bg-card px-3.5 py-2.5 text-left transition hover:bg-accent active:scale-[0.98] disabled:opacity-50"
            >
              <LocateFixed className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-xs font-semibold text-foreground leading-tight">
                  {locating ? t.prayerMap.locating : t.prayerMap.useMyLocation}
                </p>
                <p className="text-[11px] text-muted-foreground truncate">
                  {t.locationPicker.approximateRegion}
                </p>
              </div>
            </button>
          </div>

          {/* Instant search input */}
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              ref={inputRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.locationPicker.searchPlaceholder}
              aria-label={t.locationPicker.searchPlaceholder}
              className={cn(
                "w-full min-h-11 rounded-2xl border border-border bg-card pl-10 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring",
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
                className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Scrollable results list */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-2.5">
          <div className="flex items-center justify-between px-2 pb-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
              {trimmed
                ? `${searchResults.length} ${searchResults.length === 1 ? t.locationPicker.matchOne : t.locationPicker.matchMany}`
                : t.locationPicker.quickPick}
            </span>
            {currentLabel && (
              <button
                type="button"
                onClick={() => {
                  onClearLocation();
                  onClose();
                }}
                className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                <EyeOff className="h-3 w-3" /> {t.locationPicker.keepPrivate}
              </button>
            )}
          </div>

          {displayedList.length === 0 ? (
            <div className="px-4 py-8 text-center">
              <Globe2 className="mx-auto h-6 w-6 text-muted-foreground/60" aria-hidden="true" />
              <p className="mt-2 text-sm font-medium text-foreground">{t.locationPicker.noMatchTitle}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {t.locationPicker.noMatchSub}
              </p>
            </div>
          ) : (
            <ul className="space-y-1">
              {displayedList.map((r) => {
                const isSelected =
                  Boolean(currentLabel) &&
                  currentLabel?.toLowerCase() === r.name.toLowerCase();
                const hasActivePrayers = activeCountries.some(
                  (c) => c.toLowerCase() === r.name.toLowerCase(),
                );
                return (
                  <li key={r.code}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectRegion(r);
                        onClose();
                      }}
                      className={cn(
                        "flex min-h-11 w-full items-center justify-between gap-3 rounded-2xl px-3 py-2 text-left text-sm transition active:scale-[0.99]",
                        isSelected
                          ? "bg-primary/12 text-foreground font-medium"
                          : "text-foreground hover:bg-accent",
                      )}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <MapPin
                          className={cn(
                            "h-4 w-4 shrink-0",
                            isSelected
                              ? "text-primary"
                              : hasActivePrayers
                                ? "text-prayer"
                                : "text-muted-foreground",
                          )}
                          aria-hidden="true"
                        />
                        <span className="truncate">{r.name}</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-2">
                        {hasActivePrayers && !isSelected && (
                          <span className="text-[11px] text-prayer font-medium">
                            {t.locationPicker.active}
                          </span>
                        )}
                        {isSelected && <Check className="h-4 w-4 text-primary" />}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {!trimmed && (
            <p className="px-3 pt-3 pb-1 text-center text-[11px] text-muted-foreground">
              {t.locationPicker.searchAllHint} ({countries.length})
            </p>
          )}
        </div>

        {/* Footer: keep location private option if not already shown */}
        {!currentLabel && (
          <div className="shrink-0 border-t border-border/70 px-5 pt-2.5">
            <button
              type="button"
              onClick={() => {
                onClearLocation();
                onClose();
              }}
              className="flex min-h-10 w-full items-center justify-center gap-1.5 rounded-full text-xs font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              <EyeOff className="h-3.5 w-3.5" /> {t.locationPicker.shareWithoutLocation}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
