interface LoadingScreenProps {
  variant?: "fullscreen" | "inline";
  caption?: string;
}

export function LoadingScreen({ variant = "inline", caption = "A quiet moment…" }: LoadingScreenProps) {
  const heightClass = variant === "fullscreen" ? "min-h-[100dvh]" : "min-h-[60vh]";
  return (
    <div
      className={`${heightClass} flex w-full flex-col items-center justify-center gap-4 px-6 animate-fade-in`}
      role="status"
      aria-live="polite"
    >
      <div className="flex items-end gap-1.5" aria-hidden>
        <span className="h-2 w-2 rounded-full bg-primary/70 animate-[pulse_1.4s_ease-in-out_infinite]" />
        <span className="h-2 w-2 rounded-full bg-primary/70 animate-[pulse_1.4s_ease-in-out_0.2s_infinite]" />
        <span className="h-2 w-2 rounded-full bg-primary/70 animate-[pulse_1.4s_ease-in-out_0.4s_infinite]" />
      </div>
      <p className="text-xs uppercase tracking-[0.3em] text-muted-foreground">{caption}</p>
    </div>
  );
}
