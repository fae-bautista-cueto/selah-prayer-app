import { describe, test, expect, mock, beforeEach } from "bun:test";

const lovableOAuth = mock(async () => ({}));
const supabaseOAuth = mock(async () => ({ data: { url: "https://accounts.google.com/o/oauth2/auth" }, error: null }));
const getUser = mock(async () => ({
  data: { user: { id: "shared-cloud-id", user_metadata: {} } },
  error: null,
}));
const getSession = mock(async () => ({ data: { session: null }, error: null }));
const updateUser = mock(async () => ({ error: null }));
const markSignedInState = mock(() => {});
const hasCompletedLocalOnboarding = mock(() => false);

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
  origin = "https://preview.lovableproject.com",
  hostname = "preview.lovableproject.com",
  inIframe = false,
} = {}) {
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
}

setMockWindow();

const {
  buildOAuthRedirectUrl,
  isLovableBrokerHost,
  mapGoogleAuthError,
  parseOAuthCallbackFromUrl,
  signInWithGoogle,
} = await import("../lib/google-auth.ts");

beforeEach(() => {
  setMockWindow();
  for (const fn of [
    lovableOAuth,
    supabaseOAuth,
    getUser,
    getSession,
    updateUser,
    markSignedInState,
    hasCompletedLocalOnboarding,
  ]) {
    fn.mockClear();
  }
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
  test("handles cancellation, popup blocked, timeout, and account-linking mismatch cleanly", () => {
    expect(mapGoogleAuthError("Sign in was cancelled")).toEqual({
      cancelled: true,
      popupBlocked: false,
      message: null,
    });
    expect(mapGoogleAuthError("auth/popup-closed-by-user")).toEqual({
      cancelled: true,
      popupBlocked: false,
      message: null,
    });

    const blocked = mapGoogleAuthError("Popup was blocked");
    expect(blocked.cancelled).toBe(false);
    expect(blocked.popupBlocked).toBe(true);
    expect(blocked.message).toContain("blocked");

    const timeout = mapGoogleAuthError("Sign-in timed out");
    expect(timeout.cancelled).toBe(false);
    expect(timeout.message).toContain("timed out");

    const linkMismatch = mapGoogleAuthError("auth/account-exists-with-different-credential");
    expect(linkMismatch.cancelled).toBe(false);
    expect(linkMismatch.message).toContain("email & password");
  });
});

describe("signInWithGoogle — shared account session & flows", () => {
  test("returns verified Cloud identity on Lovable broker host and marks signed in", async () => {
    const result = await signInWithGoogle({
      preferredDisplayName: "Hannah",
      redirectPath: "/onboarding/account",
    });
    expect(result.user?.id).toBe("shared-cloud-id");
    expect(result.cancelled).toBe(false);
    expect(result.error).toBeNull();
    expect(result.isNewUser).toBe(true);
    expect(lovableOAuth).toHaveBeenCalledWith("google", {
      redirect_uri: "https://preview.lovableproject.com/onboarding/account",
      extraParams: { prompt: "select_account" },
    });
    expect(updateUser).toHaveBeenCalledWith({ data: { display_name: "Hannah" } });
    expect(markSignedInState).toHaveBeenCalledTimes(1);
  });

  test("does not unlock private data before a redirect establishes a session", async () => {
    lovableOAuth.mockImplementation(async () => ({ redirected: true }));
    const result = await signInWithGoogle();
    expect(result.user).toBeNull();
    expect(result.redirected).toBe(true);
    expect(result.error).toBeNull();
    expect(getUser).not.toHaveBeenCalled();
    expect(markSignedInState).not.toHaveBeenCalled();
  });

  test("does not treat a Google result without a verified Cloud session as signed in", async () => {
    getUser.mockImplementation(async () => ({
      data: { user: null },
      error: new Error("invalid"),
    }));
    const result = await signInWithGoogle();
    expect(result.user).toBeNull();
    expect(result.error).toBeTruthy();
    expect(markSignedInState).not.toHaveBeenCalled();
  });

  test("treats user cancellation cleanly without an error message", async () => {
    lovableOAuth.mockImplementation(async () => ({ error: new Error("Sign in was cancelled") }));
    const result = await signInWithGoogle();
    expect(result.user).toBeNull();
    expect(result.cancelled).toBe(true);
    expect(result.error).toBeNull();
    expect(markSignedInState).not.toHaveBeenCalled();
  });

  test("falls back to direct Supabase OAuth redirect when popup is blocked on top-level mobile/PWA", async () => {
    lovableOAuth.mockImplementation(async () => ({ error: new Error("Popup was blocked") }));
    const result = await signInWithGoogle({ redirectPath: "/auth" });
    expect(result.redirected).toBe(true);
    expect(result.error).toBeNull();
    expect(supabaseOAuth).toHaveBeenCalledWith({
      provider: "google",
      options: {
        redirectTo: "https://preview.lovableproject.com/auth",
        queryParams: { prompt: "select_account" },
      },
    });
  });

  test("uses native Supabase OAuth redirect on non-Lovable hosts (AI Studio, localhost, custom domain)", async () => {
    setMockWindow({
      origin: "https://ais-dev-123.asia-northeast1.run.app",
      hostname: "ais-dev-123.asia-northeast1.run.app",
      inIframe: false,
    });
    const result = await signInWithGoogle({ redirectPath: "/auth" });
    expect(result.redirected).toBe(true);
    expect(result.error).toBeNull();
    expect(lovableOAuth).not.toHaveBeenCalled();
    expect(supabaseOAuth).toHaveBeenCalledWith({
      provider: "google",
      options: {
        redirectTo: "https://ais-dev-123.asia-northeast1.run.app/auth",
        queryParams: { prompt: "select_account" },
      },
    });
  });

  test("deduplicates concurrent clicks while a sign-in flow is already in flight", async () => {
    let resolveOAuth;
    lovableOAuth.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveOAuth = resolve;
        }),
    );

    const first = signInWithGoogle();
    const second = signInWithGoogle();
    resolveOAuth({});

    const [r1, r2] = await Promise.all([first, second]);
    expect(lovableOAuth).toHaveBeenCalledTimes(1);
    expect(r1.user?.id).toBe("shared-cloud-id");
    expect(r2.user?.id).toBe("shared-cloud-id");
  });
});
