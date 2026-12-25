import { useState } from "react";
import { ChevronRight, Download, MoreVertical, Share, Smartphone, X } from "lucide-react";
import { usePWAInstall } from "@/hooks/use-pwa-install";
import { useOnlineStatus } from "@/hooks/use-online-status";
import { useLockBodyScroll } from "@/hooks/use-lock-body-scroll";
import { useAppLanguage } from "@/hooks/use-app-language";
import { toast } from "sonner";

type Variant = "sidebar" | "mobile-banner" | "profile-row";

export function PWAInstallButton({ variant = "sidebar" }: { variant?: Variant }) {
  const { isInstallable, isInstalled, isDismissed, isIOS, isAndroid, install, dismiss } =
    usePWAInstall();
  const isOnline = useOnlineStatus();
  const { t } = useAppLanguage();
  const [showGuide, setShowGuide] = useState<"ios" | "android" | null>(null);

  useLockBodyScroll(Boolean(showGuide));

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
      if (accepted) toast.success("Selah Guided Way is being installed on your device.");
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

  function closeGuide(alsoDismissBanner = false) {
    setShowGuide(null);
    if (alsoDismissBanner || variant === "mobile-banner") {
      dismiss();
    }
  }

  const guideModal = showGuide && (
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-foreground/25 backdrop-blur-sm sm:p-4 animate-fade-in"
      onClick={() => closeGuide(false)}
      role="dialog"
      aria-modal="true"
      aria-label="Install Selah Guided Way instructions"
    >
      <div
        className="w-full max-w-sm max-h-[88dvh] overflow-y-auto selah-card rounded-t-3xl sm:rounded-3xl p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:p-6 space-y-4 animate-fade-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto h-1 w-10 rounded-full bg-border sm:hidden" aria-hidden="true" />
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-cta text-primary-foreground shadow-soft">
              <Smartphone className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-sm font-semibold text-foreground">Install Selah Guided Way</h3>
              <p className="text-[11px] text-muted-foreground">
                {showGuide === "ios" ? "iPhone & iPad (Safari)" : "Android (Chrome / Browser)"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => closeGuide(false)}
            aria-label="Close install instructions"
            className="-mr-1.5 -mt-1.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {showGuide === "ios" ? (
          <ol className="space-y-2.5 text-sm text-muted-foreground leading-relaxed list-decimal pl-5">
            <li>
              Tap the{" "}
              <span className="inline-flex items-center gap-1 font-medium text-foreground">
                <Share className="h-3.5 w-3.5" /> Share
              </span>{" "}
              button in Safari&apos;s toolbar.
            </li>
            <li>
              Scroll down and tap{" "}
              <span className="font-medium text-foreground">Add to Home Screen</span>.
            </li>
            <li>
              Tap <span className="font-medium text-foreground">Add</span> to launch Selah Guided Way full
              screen like a native app.
            </li>
          </ol>
        ) : (
          <ol className="space-y-2.5 text-sm text-muted-foreground leading-relaxed list-decimal pl-5">
            <li>
              Tap the{" "}
              <span className="inline-flex items-center gap-0.5 font-medium text-foreground">
                <MoreVertical className="h-3.5 w-3.5" /> menu
              </span>{" "}
              button in the top-right corner of Chrome.
            </li>
            <li>
              Tap <span className="font-medium text-foreground">Install app</span> or{" "}
              <span className="font-medium text-foreground">Add to Home screen</span>.
            </li>
            <li>
              Confirm <span className="font-medium text-foreground">Install</span> to add Selah Guided Way to
              your Android launcher in standalone mode.
            </li>
          </ol>
        )}

        <button
          type="button"
          onClick={() => closeGuide(true)}
          className="w-full min-h-11 rounded-full bg-gradient-cta py-2.5 text-sm font-medium text-primary-foreground shadow-soft"
        >
          Got it
        </button>
      </div>
    </div>
  );

  if (variant === "mobile-banner") {
    // Keep hidden when dismissed or offline (so OfflineIndicator never collides).
    if (isDismissed || !isOnline) return guideModal;
    return (
      <>
        <div
          role="region"
          aria-label="Install Selah Guided Way app"
          className="pointer-events-none fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom))] inset-x-3 z-30 md:hidden animate-fade-up"
        >
          <div className="pointer-events-auto glass mx-auto flex max-w-md items-center justify-between gap-2 rounded-2xl px-3 py-2 shadow-soft border border-border/80">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src="/pwa-192x192.png"
                alt=""
                width={32}
                height={32}
                className="h-8 w-8 shrink-0 rounded-lg"
              />
              <div className="min-w-0">
                <p className="text-xs font-medium text-foreground truncate">Install Selah Guided Way</p>
                <p className="text-[11px] text-muted-foreground truncate">
                  {isIOS ? "Add to Home Screen" : "Fast, standalone app experience"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleAction}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-gradient-cta px-3.5 py-2 text-xs font-medium text-primary-foreground shadow-soft active:scale-95 transition"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Install</span>
              </button>
              <button
                type="button"
                onClick={dismiss}
                aria-label="Dismiss install banner"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground active:scale-95 transition"
              >
                <X className="h-4 w-4" aria-hidden="true" />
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
              {t.profile.installApp}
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
        className="mt-4 flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-border bg-card/90 px-3.5 py-2 text-xs font-medium text-foreground shadow-soft transition hover:border-primary/40 hover:bg-accent active:scale-[0.98]"
      >
        <Download className="h-3.5 w-3.5 text-primary" />
        {t.profile.installApp}
      </button>
      {guideModal}
    </>
  );
}
