import {
  GoogleAuthProvider,
  signInWithPopup,
  type User as FirebaseUser,
} from "firebase/auth";
import {
  ensureFirebaseUserProfile,
  getFirebaseAuth,
  isFirebaseConfigured,
} from "@/integrations/firebase/client";
import { markSignedInState } from "@/lib/auth-flow";

export type GoogleSignInResult = {
  user: FirebaseUser | null;
  cancelled: boolean;
  error: string | null;
};

function friendlyGoogleAuthError(err: unknown): { cancelled: boolean; error: string | null } {
  const code =
    typeof err === "object" && err !== null && "code" in err && typeof err.code === "string"
      ? err.code
      : "";

  if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
    return { cancelled: true, error: null };
  }
  if (code === "auth/popup-blocked") {
    return {
      cancelled: false,
      error: "Your browser blocked the Google sign-in popup. Please allow popups for this site and try again.",
    };
  }
  if (code === "auth/network-request-failed") {
    return {
      cancelled: false,
      error: "Network error while connecting to Google. Please check your connection and try again.",
    };
  }
  if (code === "auth/unauthorized-domain") {
    return {
      cancelled: false,
      error: "This domain is not authorized for Google sign-in yet.",
    };
  }
  return {
    cancelled: false,
    error: "Couldn't complete Google sign-in. Please try again.",
  };
}

/** Sign in with Google via Firebase Auth popup and ensure the user's Firestore profile exists. */
export async function signInWithGoogle(options?: {
  preferredDisplayName?: string;
}): Promise<GoogleSignInResult> {
  if (!isFirebaseConfigured) {
    return {
      user: null,
      cancelled: false,
      error: "Google sign-in is not configured yet.",
    };
  }

  const auth = getFirebaseAuth();
  if (!auth) {
    return {
      user: null,
      cancelled: false,
      error: "Google sign-in is only available in the browser.",
    };
  }

  try {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });

    const credential = await signInWithPopup(auth, provider);
    const fbUser = credential.user;

    try {
      await ensureFirebaseUserProfile(fbUser, options?.preferredDisplayName);
    } catch {
      // Profile sync failure should not block a verified Google sign-in.
    }

    markSignedInState();
    return { user: fbUser, cancelled: false, error: null };
  } catch (err) {
    const mapped = friendlyGoogleAuthError(err);
    return { user: null, cancelled: mapped.cancelled, error: mapped.error };
  }
}
