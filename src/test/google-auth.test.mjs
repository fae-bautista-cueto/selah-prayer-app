import { describe, test, expect, mock, beforeEach } from "bun:test";

const lovableOAuth = mock(async () => ({}));
const supabaseOAuth = mock(async () => ({
  data: { url: "https://accounts.google.com/o/oauth2/auth" },
  error: null,
}));
const getUser = mock(async () => ({
  data: { user: { id: "shared-cloud-id", user_metadata: {} } },
  error: null,
}));
const getSession = mock(async () => ({ data: { session: null }, error: null }));
const updateUser = mock(async () => ({ error: null }));
const markSignedInState = mock(() => {});
const hasCompletedLocalOnboarding = mock(() => false);

const mockFirebaseAuthObj = { currentUser: null };
let mockFirebaseConfigured = true;

const firebaseSignInWithPopup = mock(async () => ({
  user: {
    uid: "fb-user-123",
    email: "hannah@example.com",
    displayName: "Hannah",
    photoURL: "https://lh3.googleusercontent.com/avatar.png",
    metadata: { creationTime: new Date().toISOString() },
  },
}));
const firebaseSignInWithRedirect = mock(async () => undefined);
const firebaseGetRedirectResult = mock(async () => null);
const firebaseGetAdditionalUserInfo = mock(() => ({ isNewUser: true }));
const ensureFirebaseUserProfile = mock(async () => undefined);

class MockGoogleAuthProvider {
  params = {};
  setCustomParameters(p) {
    this.params = p;
  }
}

mock.module("firebase/auth", () => ({
  GoogleAuthProvider: MockGoogleAuthProvider,
  signInWithPopup: firebaseSignInWithPopup,
  signInWithRedirect: firebaseSignInWithRedirect,
  getRedirectResult: firebaseGetRedirectResult,
  getAdditionalUserInfo: firebaseGetAdditionalUserInfo,
}));

mock.module("../integrations/firebase/client.ts", () => ({
  get isFirebaseConfigured() {
    return mockFirebaseConfigured;
  },
  getFirebaseAuth: () => (mockFirebaseConfigured ? mockFirebaseAuthObj : null),
  ensureFirebaseUserProfile,
}));

mock.module("../integrations/lovable/index.ts", () => ({
  lovable: { auth: { signInWithOAuth: lovableOAuth } },
}));
mock.module("../integrations/supabase/client.ts", () => ({
  supabase: {
    auth: {
      signInWithOAuth: supabaseOAuth,
      getUser,
      getSession,
      updateUser,
    },
  },
}));
mock.module("../lib/auth-flow.ts", () => ({
  markSignedInState,
  hasCompletedLocalOnboarding,
}));

function setMockWindow({
  origin = "https://selah-prayer-app.lovable.app",
  hostname = "selah-prayer-app.lovable.app",
  inIframe = false,
} = {}) {
  const storage = new Map();
  const win = {
    location: { origin, hostname, search: "", hash: "", href: `${origin}/auth`, pathname: "/auth" },
    screen: { width: 1280, height: 800 },
    matchMedia: () => ({ matches: false }),
    navigator: {},
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  win.self = win;
  win.top = inIframe ? {} : win;
  globalThis.window = win;
  globalThis.sessionStorage = {
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => storage.set(k, String(v)),
    removeItem: (k) => storage.delete(k),
  };
}

setMockWindow();

const {
  buildOAuthRedirectUrl,
  consumeFirebaseRedirectResult,
  isLovableBrokerHost,
  mapGoogleAuthError,
  parseOAuthCallbackFromUrl,
  resetFirebaseRedirectSettlementForTests,
  signInWithGoogle,
} = await import("../lib/google-auth.ts");

beforeEach(() => {
  setMockWindow();
  mockFirebaseConfigured = true;
  mockFirebaseAuthObj.currentUser = null;
  resetFirebaseRedirectSettlementForTests();
  for (const fn of [
    lovableOAuth,
    supabaseOAuth,
    getUser,
    getSession,
    updateUser,
    markSignedInState,
    hasCompletedLocalOnboarding,
    firebaseSignInWithPopup,
    firebaseSignInWithRedirect,
    firebaseGetRedirectResult,
    firebaseGetAdditionalUserInfo,
    ensureFirebaseUserProfile,
  ]) {
    fn.mockClear();
  }
  firebaseSignInWithPopup.mockImplementation(async () => ({
    user: {
      uid: "fb-user-123",
      email: "hannah@example.com",
      displayName: "Hannah",
      photoURL: "https://lh3.googleusercontent.com/avatar.png",
      metadata: { creationTime: new Date().toISOString() },
    },
  }));
  firebaseSignInWithRedirect.mockImplementation(async () => undefined);
  firebaseGetRedirectResult.mockImplementation(async () => null);
  firebaseGetAdditionalUserInfo.mockImplementation(() => ({ isNewUser: true }));
  ensureFirebaseUserProfile.mockImplementation(async () => undefined);
  lovableOAuth.mockImplementation(async () => ({}));
  supabaseOAuth.mockImplementation(async () => ({
    data: { url: "https://accounts.google.com/o/oauth2/auth" },
    error: null,
  }));
  getUser.mockImplementation(async () => ({
    data: { user: { id: "shared-cloud-id", user_metadata: {} } },
    error: null,
  }));
  hasCompletedLocalOnboarding.mockImplementation(() => false);
});

describe("buildOAuthRedirectUrl", () => {
  test("builds dynamic same-origin callback URLs for localhost, preview, and production", () => {
    expect(buildOAuthRedirectUrl("/auth", "http://localhost:3000")).toBe(
      "http://localhost:3000/auth",
    );
    expect(
      buildOAuthRedirectUrl("/onboarding/account", "https://ais-dev-abc.asia-northeast1.run.app/"),
    ).toBe("https://ais-dev-abc.asia-northeast1.run.app/onboarding/account");
    expect(buildOAuthRedirectUrl("/", "https://selah.app")).toBe("https://selah.app/auth");
  });

  test("rejects open redirect paths and falls back to /auth on the same origin", () => {
    expect(buildOAuthRedirectUrl("https://evil.example/steal", "https://selah.app")).toBe(
      "https://selah.app/auth",
    );
    expect(buildOAuthRedirectUrl("//evil.example/steal", "https://selah.app")).toBe(
      "https://selah.app/auth",
    );
    expect(buildOAuthRedirectUrl("/\\evil.example", "https://selah.app")).toBe(
      "https://selah.app/auth",
    );
  });
});

describe("isLovableBrokerHost", () => {
  test("detects Lovable broker hosts and excludes standalone/custom hosts", () => {
    expect(isLovableBrokerHost("abc.lovableproject.com")).toBe(true);
    expect(isLovableBrokerHost("my-app.lovable.app")).toBe(true);
    expect(isLovableBrokerHost("ais-dev-123.asia-northeast1.run.app")).toBe(false);
    expect(isLovableBrokerHost("localhost")).toBe(false);
    expect(isLovableBrokerHost("selah.app")).toBe(false);
  });
});

describe("parseOAuthCallbackFromUrl", () => {
  test("detects PKCE code, implicit tokens, popup marker, and OAuth errors", () => {
    expect(parseOAuthCallbackFromUrl({ search: "?code=pkce_123&oauth_popup=1", hash: "" })).toEqual(
      {
        hasAuthPayload: true,
        code: "pkce_123",
        errorCode: null,
        errorMessage: null,
        isPopupCallback: true,
      },
    );

    expect(
      parseOAuthCallbackFromUrl({ search: "", hash: "#access_token=tok&refresh_token=ref" }),
    ).toEqual({
      hasAuthPayload: true,
      code: null,
      errorCode: null,
      errorMessage: null,
      isPopupCallback: false,
    });

    const err = parseOAuthCallbackFromUrl({
      search: "?error=access_denied&error_description=User+cancelled",
      hash: "",
    });
    expect(err.hasAuthPayload).toBe(false);
    expect(err.errorCode).toBe("access_denied");
    expect(err.errorMessage).toBeNull();
  });
});

describe("mapGoogleAuthError", () => {
  test("handles cancellation, popup blocked, timeout, unauthorized domain, and linking mismatch cleanly", () => {
    const cancelled1 = mapGoogleAuthError("Sign in was cancelled");
    expect(cancelled1.cancelled).toBe(true);
    expect(cancelled1.popupBlocked).toBe(false);
    expect(cancelled1.message).toBeNull();

    const cancelled2 = mapGoogleAuthError({ code: "auth/popup-closed-by-user", message: "closed" });
    expect(cancelled2.cancelled).toBe(true);
    expect(cancelled2.popupBlocked).toBe(false);
    expect(cancelled2.message).toBeNull();

    const blocked = mapGoogleAuthError({ code: "auth/popup-blocked", message: "Popup was blocked" });
    expect(blocked.cancelled).toBe(false);
    expect(blocked.popupBlocked).toBe(true);
    expect(blocked.shouldFallbackToRedirect).toBe(true);
    expect(blocked.message).toContain("blocked");

    const timeout = mapGoogleAuthError("Sign-in timed out");
    expect(timeout.cancelled).toBe(false);
    expect(timeout.message).toContain("timed out");

    const linkMismatch = mapGoogleAuthError("auth/account-exists-with-different-credential");
    expect(linkMismatch.cancelled).toBe(false);
    expect(linkMismatch.message).toContain("email & password");

    const unauth = mapGoogleAuthError({ code: "auth/unauthorized-domain", message: "Unauthorized" });
    expect(unauth.cancelled).toBe(false);
    expect(unauth.message).toContain("selah-prayer-app.lovable.app");
    expect(unauth.message).toContain("Authorized Domains");
  });
});

describe("signInWithGoogle — Firebase popup & redirect flows", () => {
  test("signs in via Firebase signInWithPopup immediately without blocking on Firestore profile sync", async () => {
    let resolveProfile;
    ensureFirebaseUserProfile.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveProfile = resolve;
        }),
    );

    const result = await signInWithGoogle({
      preferredDisplayName: "Hannah",
      redirectPath: "/onboarding/account",
    });
    expect(result.user?.id).toBe("fb-user-123");
    expect(result.provider).toBe("firebase");
    expect(result.cancelled).toBe(false);
    expect(result.redirected).toBe(false);
    expect(result.error).toBeNull();
    expect(result.isNewUser).toBe(true);
    expect(firebaseSignInWithPopup).toHaveBeenCalledTimes(1);
    expect(ensureFirebaseUserProfile).toHaveBeenCalledTimes(1);
    expect(markSignedInState).toHaveBeenCalledWith("fb-user-123");
    resolveProfile();
  });

  test("skips onboarding immediately when uid-keyed local onboarding cache is already set", async () => {
    hasCompletedLocalOnboarding.mockImplementation((uid) => uid === "fb-user-123");
    const result = await signInWithGoogle({ redirectPath: "/auth" });
    expect(result.user?.id).toBe("fb-user-123");
    expect(result.isNewUser).toBe(false);
    expect(hasCompletedLocalOnboarding).toHaveBeenCalledWith("fb-user-123");
  });

  test("falls back to signInWithRedirect when popup is blocked in a top-level browser tab", async () => {
    firebaseSignInWithPopup.mockImplementation(async () => {
      const err = new Error("Popup blocked");
      err.code = "auth/popup-blocked";
      throw err;
    });

    const result = await signInWithGoogle({ redirectPath: "/auth" });
    expect(result.user).toBeNull();
    expect(result.redirected).toBe(true);
    expect(result.cancelled).toBe(false);
    expect(result.error).toBeNull();
    expect(firebaseSignInWithRedirect).toHaveBeenCalledTimes(1);
    expect(markSignedInState).not.toHaveBeenCalled();
  });

  test("returns a clear popup-blocked error without calling signInWithRedirect inside an iframe", async () => {
    setMockWindow({ inIframe: true });
    firebaseSignInWithPopup.mockImplementation(async () => {
      const err = new Error("Popup blocked");
      err.code = "auth/popup-blocked";
      throw err;
    });

    const result = await signInWithGoogle({ redirectPath: "/auth" });
    expect(result.redirected).toBe(false);
    expect(result.cancelled).toBe(false);
    expect(result.error).toContain("blocked");
    expect(firebaseSignInWithRedirect).not.toHaveBeenCalled();
  });

  test("treats popup dismissal cleanly as cancellation without an error message", async () => {
    firebaseSignInWithPopup.mockImplementation(async () => {
      const err = new Error("Popup closed");
      err.code = "auth/popup-closed-by-user";
      throw err;
    });

    const result = await signInWithGoogle();
    expect(result.user).toBeNull();
    expect(result.cancelled).toBe(true);
    expect(result.error).toBeNull();
    expect(markSignedInState).not.toHaveBeenCalled();
  });

  test("surfaces auth/unauthorized-domain with the current hostname so it never fails silently", async () => {
    firebaseSignInWithPopup.mockImplementation(async () => {
      const err = new Error("Firebase: Error (auth/unauthorized-domain).");
      err.code = "auth/unauthorized-domain";
      throw err;
    });

    const result = await signInWithGoogle();
    expect(result.user).toBeNull();
    expect(result.cancelled).toBe(false);
    expect(result.error).toContain("selah-prayer-app.lovable.app");
    expect(result.error).toContain("Authorized Domains");
    expect(firebaseSignInWithRedirect).not.toHaveBeenCalled();
  });

  test("settles getRedirectResult cleanly on redirect return and syncs Firestore profile", async () => {
    firebaseGetRedirectResult.mockImplementation(async () => ({
      user: {
        uid: "fb-redirect-user",
        email: "redirect@example.com",
        displayName: "Grace",
        photoURL: null,
        metadata: { creationTime: new Date().toISOString() },
      },
    }));

    const first = await consumeFirebaseRedirectResult();
    const second = await consumeFirebaseRedirectResult();
    expect(first.user?.uid).toBe("fb-redirect-user");
    expect(first.error).toBeNull();
    expect(first.isNewUser).toBe(true);
    expect(second.user?.uid).toBe("fb-redirect-user");
    expect(firebaseGetRedirectResult).toHaveBeenCalledTimes(1);
    expect(ensureFirebaseUserProfile).toHaveBeenCalledTimes(1);
    expect(markSignedInState).toHaveBeenCalledTimes(1);
  });

  test("surfaces errors thrown by getRedirectResult without swallowing them", async () => {
    firebaseGetRedirectResult.mockImplementation(async () => {
      const err = new Error("Firebase: Error (auth/unauthorized-domain).");
      err.code = "auth/unauthorized-domain";
      throw err;
    });

    const settled = await consumeFirebaseRedirectResult();
    expect(settled.user).toBeNull();
    expect(settled.code).toBe("auth/unauthorized-domain");
    expect(settled.error).toContain("selah-prayer-app.lovable.app");
  });

  test("deduplicates concurrent clicks while a sign-in flow is already in flight", async () => {
    let resolvePopup;
    firebaseSignInWithPopup.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolvePopup = resolve;
        }),
    );

    const first = signInWithGoogle();
    const second = signInWithGoogle();
    resolvePopup({
      user: {
        uid: "fb-user-123",
        email: "hannah@example.com",
        displayName: "Hannah",
        photoURL: null,
        metadata: { creationTime: new Date().toISOString() },
      },
    });

    const [r1, r2] = await Promise.all([first, second]);
    expect(firebaseSignInWithPopup).toHaveBeenCalledTimes(1);
    expect(r1.user?.id).toBe("fb-user-123");
    expect(r2.user?.id).toBe("fb-user-123");
  });
});
