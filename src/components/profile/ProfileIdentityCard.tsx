import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  getFirebaseUserProfile,
  sanitizeDisplayName,
  updateFirebaseUserIdentity,
} from "@/integrations/firebase/client";
import { Camera, Loader2 } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { useAppLanguage } from "@/hooks/use-app-language";

type Profile = { id: string; display_name: string | null; avatar_url: string | null };

export function ProfileIdentityCard({
  userId,
  email,
  provider = "supabase",
  initialDisplayName,
  initialAvatarUrl,
}: {
  userId: string;
  email: string | null | undefined;
  provider?: "supabase" | "firebase";
  initialDisplayName?: string | null;
  initialAvatarUrl?: string | null;
}) {
  const [profile, setProfile] = useState<Profile | null>(() =>
    provider === "firebase"
      ? {
          id: userId,
          display_name: initialDisplayName ?? null,
          avatar_url: initialAvatarUrl ?? null,
        }
      : null,
  );
  const [name, setName] = useState(initialDisplayName ?? "");
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const qc = useQueryClient();
  const { t } = useAppLanguage();

  useEffect(() => {
    let cancelled = false;
    if (provider === "firebase") {
      getFirebaseUserProfile(userId)
        .then((fbProfile) => {
          if (cancelled || !fbProfile) return;
          setProfile({
            id: userId,
            display_name: fbProfile.displayName || initialDisplayName || null,
            avatar_url: fbProfile.photoUrl || initialAvatarUrl || null,
          });
          setName(fbProfile.displayName || initialDisplayName || "");
        })
        .catch(() => {});
      return () => {
        cancelled = true;
      };
    }

    supabase
      .from("profiles")
      .select("id, display_name, avatar_url")
      .eq("id", userId)
      .maybeSingle()
      .then(({ data }) => {
        if (cancelled || !data) return;
        setProfile(data as Profile);
        setName(data.display_name ?? "");
      });
    return () => {
      cancelled = true;
    };
  }, [userId, provider, initialDisplayName, initialAvatarUrl]);

  async function saveName() {
    const trimmed = name.trim();
    if (trimmed === (profile?.display_name ?? "")) return;
    if (provider === "firebase") {
      const cleaned = sanitizeDisplayName(trimmed, "");
      if (!cleaned) {
        setName(profile?.display_name ?? initialDisplayName ?? "");
        toast.error("Please enter a display name.");
        return;
      }
      setSaving(true);
      try {
        await updateFirebaseUserIdentity(userId, { displayName: cleaned });
        setName(cleaned);
        setProfile((p) =>
          p
            ? { ...p, display_name: cleaned }
            : { id: userId, display_name: cleaned, avatar_url: initialAvatarUrl ?? null },
        );
        qc.invalidateQueries({ queryKey: ["profile-identity"] });
        toast.success("Saved.");
      } catch {
        toast.error("Couldn't save your name.");
      } finally {
        setSaving(false);
      }
      return;
    }

    setSaving(true);

    const { error } = await supabase
      .from("profiles")
      .update({ display_name: name.trim() || null })
      .eq("id", userId);
    setSaving(false);
    if (error) {
      toast.error("Couldn't save your name.");
      return;
    }
    setProfile((p) => (p ? { ...p, display_name: name.trim() || null } : p));
    qc.invalidateQueries({ queryKey: ["profile-identity"] });
    toast.success("Saved.");
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (provider === "firebase") {
      toast("Your profile photo is synced from your Google account.");
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error("Image must be under 2 MB.");
      return;
    }
    setUploading(true);
    const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
    const path = `${userId}/avatar.${ext}`;
    const { error: upErr } = await supabase.storage
      .from("avatars")
      .upload(path, file, { upsert: true, contentType: file.type });
    if (upErr) {
      setUploading(false);
      toast.error("Couldn't upload photo.");
      return;
    }
    const { data } = supabase.storage.from("avatars").getPublicUrl(path);
    const cacheBusted = `${data.publicUrl}?v=${Date.now()}`;
    const { error: updErr } = await supabase
      .from("profiles")
      .update({ avatar_url: cacheBusted })
      .eq("id", userId);
    setUploading(false);
    if (updErr) {
      toast.error("Couldn't save photo.");
      return;
    }
    setProfile((p) => (p ? { ...p, avatar_url: cacheBusted } : p));
    qc.invalidateQueries({ queryKey: ["profile-identity"] });
    toast.success("Photo updated.");
  }

  const initials = (name || email || "?").trim().slice(0, 1).toUpperCase();

  return (
    <div className="selah-card p-4 md:p-5 flex items-center gap-4">
      <div className="relative">
        <Avatar className="h-16 w-16 ring-2 ring-border">
          {profile?.avatar_url && <AvatarImage src={profile.avatar_url} alt="Profile photo" />}
          <AvatarFallback className="text-lg font-medium">{initials}</AvatarFallback>
        </Avatar>
        {provider === "supabase" && (
          <>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              aria-label="Change profile photo"
              className="absolute -bottom-1.5 -right-1.5 h-9 w-9 rounded-full bg-gradient-cta text-primary-foreground shadow-soft flex items-center justify-center active:scale-95 transition"
            >
              {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
            </button>
            <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={onFile} />
          </>
        )}
      </div>
      <div className="flex-1 min-w-0 space-y-1">
        <label className="text-[10px] uppercase tracking-[0.25em] text-muted-foreground">{t.profile.yourName}</label>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          onBlur={saveName}
          placeholder={t.profile.addYourName}
          maxLength={60}
          className="w-full bg-transparent border-b border-transparent focus:border-border text-base font-medium focus:outline-none transition"
        />
        <p className="text-[11px] text-muted-foreground truncate">{email}</p>
        {saving && <p className="text-[10px] text-muted-foreground">{t.profile.saving}</p>}
      </div>
    </div>
  );
}
