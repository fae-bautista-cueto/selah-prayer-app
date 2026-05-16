import { BookOpen, HandHeart, CheckCircle2, Sparkles } from "lucide-react";

export const KIND_META = {
  reflection: { label: "Reflection", icon: Sparkles, color: "text-journal", bg: "bg-journal/15" },
  saved_verse: { label: "Saved verse", icon: BookOpen, color: "text-truth", bg: "bg-truth/10" },
  prayer: { label: "Prayer", icon: HandHeart, color: "text-prayer", bg: "bg-prayer/10" },
  answered_prayer: { label: "Answered", icon: CheckCircle2, color: "text-success", bg: "bg-success/15" },
} as const;

export type JournalKind = keyof typeof KIND_META;

export type Mood = "peaceful" | "anxious" | "grateful" | "hopeful" | "weary" | "joyful";

export const MOOD_META: Record<Mood, { emoji: string; label: string; tint: string }> = {
  peaceful: { emoji: "🕊", label: "Peaceful", tint: "bg-truth/10 text-truth" },
  anxious: { emoji: "😟", label: "Anxious", tint: "bg-prayer/10 text-prayer" },
  grateful: { emoji: "🙏", label: "Grateful", tint: "bg-success/15 text-success" },
  hopeful: { emoji: "✨", label: "Hopeful", tint: "bg-primary/10 text-primary" },
  weary: { emoji: "😔", label: "Weary", tint: "bg-muted text-muted-foreground" },
  joyful: { emoji: "🌿", label: "Joyful", tint: "bg-journal/15 text-journal" },
};

export const MOODS: Mood[] = ["peaceful", "anxious", "grateful", "hopeful", "weary", "joyful"];
