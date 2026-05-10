import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useAuth } from "@/hooks/use-auth";
import { useState } from "react";
import { LogOut, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/profile")({
  component: ProfilePage,
});

function ProfilePage() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);

  async function handleLogout() {
    await signOut();
    navigate({ to: "/" });
  }

  async function handleDelete() {
    setDeleting(true);
    try {
      // Wipe user-owned rows; auth row will be cleaned up server-side later.
      await Promise.all([
        supabase.from("journal_entries").delete().eq("user_id", user!.id),
        supabase.from("prayer_requests").delete().eq("user_id", user!.id),
        supabase.from("sessions").delete().eq("user_id", user!.id),
      ]);
      await signOut();
      toast.success("Your data has been removed.");
      navigate({ to: "/" });
    } catch {
      toast.error("Couldn't delete account.");
      setDeleting(false);
    }
  }

  return (
    <div className="max-w-xl mx-auto px-5 md:px-8 py-10 space-y-8 animate-fade-in pb-32">
      <h1 className="text-2xl font-light">Profile</h1>

      <div className="selah-card p-5 space-y-1">
        <p className="text-[10px] uppercase tracking-[0.25em] text-muted-foreground">Email</p>
        <p className="text-sm">{user?.email}</p>
      </div>

      <div className="space-y-3">
        <button
          onClick={handleLogout}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-full bg-card text-sm shadow-soft hover:opacity-90"
        >
          <LogOut className="h-4 w-4" /> Sign out
        </button>

        {!confirming ? (
          <button
            onClick={() => setConfirming(true)}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-full text-sm text-destructive hover:bg-destructive/5"
          >
            <Trash2 className="h-4 w-4" /> Delete account
          </button>
        ) : (
          <div className="selah-card p-4 space-y-3">
            <p className="text-sm text-foreground">
              This permanently removes your sessions, journal, and prayer requests.
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => setConfirming(false)}
                className="flex-1 px-4 py-2 rounded-full bg-card text-sm"
              >
                Cancel
              </button>
              <button
                onClick={handleDelete}
                disabled={deleting}
                className="flex-1 px-4 py-2 rounded-full bg-destructive text-destructive-foreground text-sm disabled:opacity-50"
              >
                {deleting ? "…" : "Yes, delete"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
