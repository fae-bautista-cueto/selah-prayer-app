import { useEffect, useState } from "react";
import { ChevronRight, Download, MoreVertical, Share, Smartphone, X } from "lucide-react";
import { usePWAInstall } from "@/hooks/use-pwa-install";
import { toast } from "sonner";

const DISMISS_KEY = "selah:pwa-banner-dismissed";

type Variant = "sidebar" | "mobile-banner" | "profile-row";

export function PWAInstallButton({ variant = "sidebar" }: { variant?: Variant }) {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState<"ios" | "android" | null>(null);
  const [dismissed, setDismissed] = useState(true);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setDismissed(sessionStorage.getItem(DISMISS_KEY) === "1");
  }, []);

  // Suppress completely when already running as an installed standalone PWA.
  if (isInstalled) return null;

  // Profile row stays visible on Android even before Chrome fires beforeinstallprompt,
  // giving users clear step-by-step "Add to Home screen" instructions.
  const canShow =
    isInstallable || isIOS || (variant === "profile-row" && isAndroid);
  if (!canShow) return null;

  async function handleAction() {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) toast.success("Selah is being installed on your device.");
      return;
    }
    if (isIOS) {
      setShowGuide("ios");
      return;
    }
    if (isAndroid) {
      setShowGuide("android");
    }
  }

  function handleDismiss() {
    setDismissed(true);
    if (typeof window !== "undefined") {
      sessionStorage.setItem(DISMISS_KEY, "1");
    }
  }

  const guideModal = showGuide && (
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-foreground/25 backdrop-blur-sm sm:p-4 animate-fade-in"
      onClick={() => setShowGuide(null)}
    >
      <div
        className="w-full max-w-sm selah-card rounded-t-3xl sm:rounded-3xl p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:p-6 space-y-4 animate-fade-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-gradient-cta text-primary-foreground shadow-soft">
              <Smartphone className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-sm font-semibold text-foreground">Install Selah</h3>
              <p className="text-[11px] text-muted-foreground">
                {showGuide === "ios" ? "iPhone & iPad (Safari)" : "Android (Chrome / Browser)"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowGuide(null)}
            aria-label="Close install instructions"
            className="-mr-1.5 -mt-1.5 flex h-10 w-10 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {showGuide === "ios" ? (
          <ol className="space-y-2.5 text-sm text-muted-foreground leading-relaxed list-decimal pl-5">
            <li>
              Tap the <span className="inline-flex items-center gap-1 font-medium text-foreground"><Share className="h-3.5 w-3.5" /> Share</span> button in Safari&apos;s toolbar.
            </li>
            <li>
              Scroll down and tap <span className="font-medium text-foreground">Add to Home Screen</span>.
            </li>
            <li>
              Tap <span className="font-medium text-foreground">Add</span> to launch Selah full screen like a native app.
            </li>
          </ol>
        ) : (
          <ol className="space-y-2.5 text-sm text-muted-foreground leading-relaxed list-decimal pl-5">
            <li>
              Tap the <span className="inline-flex items-center gap-0.5 font-medium text-foreground"><MoreVertical className="h-3.5 w-3.5" /> menu</span> button in the top-right corner of Chrome.
            </li>
            <li>
              Tap <span className="font-medium text-foreground">Install app</span> or <span className="font-medium text-foreground">Add to Home screen</span>.
            </li>
            <li>
              Confirm <span className="font-medium text-foreground">Install</span> to add Selah to your Android launcher in standalone mode.
            </li>
          </ol>
        )}

        <button
          type="button"
          onClick={() => setShowGuide(null)}
          className="w-full min-h-11 rounded-full bg-gradient-cta py-2.5 text-sm font-medium text-primary-foreground shadow-soft"
        >
          Got it
        </button>
      </div>
    </div>
  );

  if (variant === "mobile-banner") {
    if (dismissed) return null;
    return (
      <>
        <div className="fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom))] inset-x-3 z-40 md:hidden animate-fade-up">
          <div className="glass mx-auto flex max-w-md items-center justify-between gap-2.5 rounded-2xl px-3.5 py-2.5 shadow-soft border border-border/80">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src="/pwa-192x192.png"
                alt=""
                width={32}
                height={32}
                className="h-8 w-8 shrink-0 rounded-lg"
              />
              <div className="min-w-0">
                <p className="text-xs font-medium text-foreground truncate">Install Selah</p>
                <p className="text-[11px] text-muted-foreground truncate">
                  {isIOS ? "Add to Home Screen" : "Fast, standalone app experience"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleAction}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-gradient-cta px-3.5 py-2 text-xs font-medium text-primary-foreground shadow-soft active:scale-95 transition"
              >
                <Download className="h-3.5 w-3.5" />
                Install
              </button>
              <button
                type="button"
                onClick={handleDismiss}
                aria-label="Dismiss install banner"
                className="flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
        {guideModal}
      </>
    );
  }

  if (variant === "profile-row") {
    return (
      <>
        <li>
          <button
            type="button"
            onClick={handleAction}
            className="w-full min-h-12 flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-accent text-sm"
          >
            <span className="flex items-center gap-3 text-foreground">
              <Download className="h-4 w-4 shrink-0 text-primary" />
              {isIOS
                ? "Install Selah on Home Screen"
                : isAndroid && !isInstallable
                  ? "Install Selah on Android"
                  : "Install Selah app"}
            </span>
            <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
          </button>
        </li>
        {guideModal}
      </>
    );
  }

  // Default: sidebar variant
  return (
    <>
      <button
        type="button"
        onClick={handleAction}
        className="mt-4 flex w-full items-center justify-center gap-2 rounded-full border border-border bg-card/90 px-3.5 py-2 text-xs font-medium text-foreground shadow-soft transition hover:border-primary/40 hover:bg-accent active:scale-[0.98]"
      >
        <Download className="h-3.5 w-3.5 text-primary" />
        {isIOS ? "Install on iOS" : "Install App"}
      </button>
      {guideModal}
    </>
  );
}
