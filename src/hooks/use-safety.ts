import { useCallback, useEffect, useMemo, useState } from "react";
import {
  getFirebaseAuth,
  hideFirebaseItem,
  listFirebaseHiddenItems,
  submitFirebaseReport,
} from "@/integrations/firebase/client";
import {
  hideItemLocally,
  loadHiddenItemKeys,
  makeHiddenKey,
  mergeHiddenItemsLocally,
  normalizeReportNote,
  REPORT_NOT_SENT_COPY,
  subscribeHiddenItems,
  type ReportReason,
  type SafetyTargetType,
} from "@/lib/safety";

export function useHiddenItems(userId: string | null | undefined, isFirebase: boolean) {
  const [keys, setKeys] = useState<string[]>(() => loadHiddenItemKeys(userId));

  useEffect(() => {
    setKeys(loadHiddenItemKeys(userId));
    const unsubscribe = subscribeHiddenItems(() => {
      setKeys(loadHiddenItemKeys(userId));
    });
    function onStorage(e: StorageEvent) {
      if (!e.key || e.key.startsWith("selah:hidden-items:")) {
        setKeys(loadHiddenItemKeys(userId));
      }
    }
    window.addEventListener("storage", onStorage);
    return () => {
      unsubscribe();
      window.removeEventListener("storage", onStorage);
    };
  }, [userId]);

  useEffect(() => {
    const firebaseUid = isFirebase ? userId : getFirebaseAuth()?.currentUser?.uid;
    if (!firebaseUid) return;
    let cancelled = false;
    void listFirebaseHiddenItems(firebaseUid)
      .then((remote) => {
        if (cancelled || remote.length === 0) return;
        mergeHiddenItemsLocally(userId ?? firebaseUid, remote);
      })
      .catch(() => {
        // Local hidden list still works if Firestore is temporarily unreachable
      });
    return () => {
      cancelled = true;
    };
  }, [userId, isFirebase]);

  const hiddenSet = useMemo(() => new Set(keys), [keys]);

  const isHidden = useCallback(
    (targetType: SafetyTargetType, targetId: string): boolean => {
      if (!targetId) return false;
      return hiddenSet.has(makeHiddenKey(targetType, targetId));
    },
    [hiddenSet],
  );

  const hideItem = useCallback(
    async (targetType: SafetyTargetType, targetId: string) => {
      hideItemLocally(userId, targetType, targetId);
      const firebaseUid = isFirebase ? userId : getFirebaseAuth()?.currentUser?.uid;
      if (firebaseUid) {
        try {
          await hideFirebaseItem(firebaseUid, { targetType, targetId });
        } catch {
          // Local hide already applied cleanly
        }
      }
    },
    [userId, isFirebase],
  );

  return {
    hiddenKeys: keys,
    isHidden,
    hideItem,
  };
}

export async function submitSafetyReport(input: {
  userId: string | null | undefined;
  isFirebase: boolean;
  targetType: SafetyTargetType;
  targetId: string;
  reason: ReportReason;
  note?: string;
  /** Sends the report to the Selah team. Required for signed-in accounts. */
  fallbackSupabaseReport?: (payload: {
    subjectType: SafetyTargetType;
    subjectId: string;
    reason?: string;
  }) => Promise<unknown>;
}): Promise<{ persistedTo: "firebase" | "supabase" }> {
  const cleanNote = normalizeReportNote(input.note);
  // Immediately hide from the user's own view regardless of network timing
  hideItemLocally(input.userId, input.targetType, input.targetId);

  const firebaseUid = input.isFirebase
    ? (input.userId ?? getFirebaseAuth()?.currentUser?.uid ?? null)
    : (getFirebaseAuth()?.currentUser?.uid ?? null);

  if (firebaseUid) {
    await submitFirebaseReport({
      reporterId: firebaseUid,
      targetType: input.targetType,
      targetId: input.targetId,
      reason: input.reason,
      note: cleanNote,
    });
    void hideFirebaseItem(firebaseUid, {
      targetType: input.targetType,
      targetId: input.targetId,
    }).catch(() => {});
    return { persistedTo: "firebase" };
  }

  // A report that never leaves the device protects nobody, so never report
  // success unless it was actually delivered.
  if (!input.fallbackSupabaseReport) {
    throw new Error(REPORT_NOT_SENT_COPY);
  }
  const formattedReason = cleanNote
    ? `${input.reason}: ${cleanNote}`.slice(0, 500)
    : input.reason;
  try {
    await input.fallbackSupabaseReport({
      subjectType: input.targetType,
      subjectId: input.targetId,
      reason: formattedReason,
    });
  } catch {
    throw new Error(REPORT_NOT_SENT_COPY);
  }
  return { persistedTo: "supabase" };
}
