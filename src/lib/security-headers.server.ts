const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "form-action 'self' https://accounts.google.com",
  "frame-ancestors 'self' https://aistudio.google.com https://*.google.com https://*.usercontent.goog",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://apis.google.com https://accounts.google.com https://www.gstatic.com https://www.googletagmanager.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https://*.googleusercontent.com https://firebasestorage.googleapis.com https://*.supabase.co https://pub-bb2e103a32db4e198524a2e9ed8f35b4.r2.dev https://tile.openstreetmap.org https://*.tile.openstreetmap.org",
  "connect-src 'self' https://*.googleapis.com https://*.firebaseio.com wss://*.firebaseio.com https://*.firebaseapp.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://*.supabase.co wss://*.supabase.co https://accounts.google.com https://bible.helloao.org https://*.tuxr.com",
  "frame-src 'self' https://*.firebaseapp.com https://accounts.google.com https://*.google.com",
  "worker-src 'self'",
  "manifest-src 'self'",
].join("; ");

const PERMISSIONS_POLICY = [
  "camera=()",
  "microphone=()",
  "geolocation=(self)",
  "payment=()",
  "usb=()",
].join(", ");

export function isHttpsRequest(request: Request): boolean {
  const forwardedProto = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
  if (forwardedProto === "https") return true;
  try {
    return new URL(request.url).protocol === "https:";
  } catch {
    return false;
  }
}

export function isSensitiveApiPath(pathname: string): boolean {
  return pathname.startsWith("/_server") || pathname.startsWith("/api/");
}

export function buildSecurityHeaders(request: Request): Record<string, string> {
  const headers: Record<string, string> = {
    "content-security-policy": CONTENT_SECURITY_POLICY,
    "x-content-type-options": "nosniff",
    "referrer-policy": "strict-origin-when-cross-origin",
    "permissions-policy": PERMISSIONS_POLICY,
    // Allow Firebase / Google OAuth popup windows to communicate back via window.opener
    "cross-origin-opener-policy": "same-origin-allow-popups",
  };

  if (isHttpsRequest(request)) {
    headers["strict-transport-security"] = "max-age=31536000; includeSubDomains";
  }

  let pathname = "/";
  try {
    pathname = new URL(request.url).pathname;
  } catch {
    pathname = "/";
  }

  if (isSensitiveApiPath(pathname)) {
    headers["cache-control"] = "no-store";
  }

  return headers;
}

export function applySecurityHeaders(response: Response, request: Request): Response {
  const securityHeaders = buildSecurityHeaders(request);
  const nextHeaders = new Headers(response.headers);

  for (const [key, value] of Object.entries(securityHeaders)) {
    // Respect explicit Cache-Control if the handler set a stricter or intentional directive
    if (key === "cache-control" && nextHeaders.has("cache-control")) {
      continue;
    }
    if (!nextHeaders.has(key)) {
      nextHeaders.set(key, value);
    }
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers: nextHeaders,
  });
}
