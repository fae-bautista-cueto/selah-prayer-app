import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useAuth } from "@/hooks/use-auth";
import { MobileBackBar } from "@/components/nav/MobileBackBar";
import { SoftNotificationPrompt } from "@/components/notifications/SoftNotificationPrompt";
import { upsertNotificationPreferences } from "@/lib/onboarding.functions";
import { updateFirebaseNotifPrefs } from "@/integrations/firebase/client";
import { saveExtendedNotificationSettings } from "@/lib/notifications";
import { writeOnboarding } from "@/components/onboarding/OnboardingLayout";

export const Route = createFileRoute("/onboarding/notifications")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [{ title: "Quiet Notifications — Selah Guided Way" }],
  }),
  component: OnboardingNotificationsPage,
});

function OnboardingNotificationsPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const saveNotif = useServerFn(upsertNotificationPreferences);

  async function persistEnabledChoice() {
    const prefs = {
      notify_prayer_commitment: true,
      notify_encouragement: true,
      notify_circle_activity: true,
    };
    writeOnboarding({ notifications: prefs });
    if (user) {
      saveExtendedNotificationSettings(user.id, {
        prayersAndEncouragements: true,
        connectionRequests: true,
      });
      try {
        if (user.provider === "firebase") {
          await updateFirebaseNotifPrefs(user.id, prefs);
        } else {
          await saveNotif({ data: prefs });
        }
      } catch {
        // Non-blocking during onboarding
      }
    }
  }

  return (
    <div className="min-h-[100dvh] flex flex-col px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-6 md:px-8 md:py-10 max-w-xl mx-auto w-full animate-fade-in">
      <MobileBackBar label="Back" fallbackTo="/onboarding/welcome" />
      <div className="flex-1 flex flex-col justify-center py-6 space-y-5">
        <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-primary">
          Quiet notifications
        </p>
        <SoftNotificationPrompt
          variant="inline"
          onEnabled={async () => {
            await persistEnabledChoice();
            void navigate({ to: "/onboarding/tour", replace: true });
          }}
          onDismiss={() => {
            void navigate({ to: "/onboarding/tour", replace: true });
          }}
        />
      </div>
    </div>
  );
}
