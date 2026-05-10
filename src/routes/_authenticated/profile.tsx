import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useAuth } from "@/hooks/use-auth";

export const Route = createFileRoute("/_authenticated/profile")({
  component: ProfilePage,
});

function ProfilePage() {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await signOut();
    navigate({ to: "/" });
  }

  return (
    <div className="max-w-xl mx-auto px-5 md:px-8 py-10 space-y-8 animate-fade-in">
      <h1 className="text-xl font-light">Profile</h1>
      <div className="selah-card p-5 space-y-1">
        <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Email</p>
        <p className="text-sm">{user?.email}</p>
      </div>
      <div className="space-y-2">
        <button onClick={handleLogout} className="w-full px-4 py-2.5 rounded-full border border-border bg-card text-sm hover:bg-accent">
          Sign out
        </button>
      </div>
    </div>
  );
}
