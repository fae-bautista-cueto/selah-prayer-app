interface LoadingScreenProps {
  variant?: "fullscreen" | "inline";
  caption?: string;
}

export function LoadingScreen({ variant = "inline", caption = "Just a moment" }: LoadingScreenProps) {
  const heightClass = variant === "fullscreen" ? "min-h-[100dvh]" : "min-h-[60vh]";
  return (
    <div
      className={`${heightClass} flex w-full flex-col items-center justify-center gap-4 px-6 animate-fade-in`}
      role="status"
      aria-live="polite"
    >
      <div className="flex items-end gap-1.5" aria-hidden>
        <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/60 animate-[pulse_1.4s_ease-in-out_infinite]" />
        <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/60 animate-[pulse_1.4s_ease-in-out_0.2s_infinite]" />
        <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/60 animate-[pulse_1.4s_ease-in-out_0.4s_infinite]" />
      </div>
      <p className="text-sm text-muted-foreground">{caption}</p>
    </div>
  );
}
