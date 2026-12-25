import "./lib/error-capture";

import { consumeLastCapturedError, isClientAbortError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
import { renderLoadingPage } from "./lib/loading-page";
import { applySecurityHeaders } from "./lib/security-headers.server";

type ServerEntry = {
  fetch: (request: Request, env: unknown, ctx: unknown) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m as { default?: ServerEntry }).default ?? (m as unknown as ServerEntry),
    );
  }
  return serverEntryPromise;
}

function htmlResponse(
  body: string,
  status: number,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(body, {
    status,
    headers: { "content-type": "text/html; charset=utf-8", ...extraHeaders },
  });
}

function jsonResponse(
  payload: Record<string, unknown>,
  status: number,
  extraHeaders: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", ...extraHeaders },
  });
}

function expectsHtml(request: Request): boolean {
  const url = new URL(request.url);
  if (url.pathname.startsWith("/_server") || url.pathname.startsWith("/api/")) {
    return false;
  }
  const accept = request.headers.get("accept") ?? "";
  return request.method === "GET" && (!accept || accept.includes("text/html"));
}

function brandedErrorResponse(request: Request): Response {
  if (!expectsHtml(request)) {
    return jsonResponse({ ok: false, error: "Temporary server error. Please try again." }, 500);
  }
  return htmlResponse(renderErrorPage(), 500);
}

function brandedLoadingResponse(request: Request): Response {
  if (!expectsHtml(request)) {
    return jsonResponse(
      { ok: false, error: "Server is warming up. Please retry." },
      503,
      { "retry-after": "1" },
    );
  }
  return htmlResponse(renderLoadingPage(), 503, { "retry-after": "1" });
}

function clientClosedResponse(): Response {
  return new Response(null, { status: 499 });
}

function isCatastrophicSsrErrorBody(body: string, responseStatus: number): boolean {
  let payload: unknown;
  try {
    payload = JSON.parse(body);
  } catch {
    return false;
  }

  if (!payload || Array.isArray(payload) || typeof payload !== "object") {
    return false;
  }

  const fields = payload as Record<string, unknown>;
  const expectedKeys = new Set(["message", "status", "unhandled"]);
  if (!Object.keys(fields).every((key) => expectedKeys.has(key))) {
    return false;
  }

  return (
    fields.unhandled === true &&
    fields.message === "HTTPError" &&
    (fields.status === undefined || fields.status === responseStatus)
  );
}

// h3 swallows in-handler throws (including client socket aborts) into a normal
// 500 Response with body {"unhandled":true,"message":"HTTPError"} — try/catch
// alone never fires for those. Distinguish benign client disconnects from real
// captured errors, and recover gracefully for transient hydration races.
async function normalizeCatastrophicSsrResponse(
  response: Response,
  request: Request,
): Promise<Response> {
  if (request.signal?.aborted) {
    consumeLastCapturedError();
    return clientClosedResponse();
  }

  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text().catch(() => "");
  if (!isCatastrophicSsrErrorBody(body, response.status)) {
    return response;
  }

  const captured = consumeLastCapturedError();
  if (captured) {
    if (isClientAbortError(captured)) {
      return clientClosedResponse();
    }
    console.error(captured);
    return brandedErrorResponse(request);
  }

  // No real error captured — typically an aborted client connection or
  // transient SSR stream race. Respond with a clean retryable response.
  return brandedLoadingResponse(request);
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    // If the client already disconnected before SSR starts, exit cleanly
    // instead of handing an aborted stream to h3.
    if (request.signal?.aborted) {
      return clientClosedResponse();
    }

    let handler: ServerEntry;
    try {
      handler = await getServerEntry();
    } catch (error) {
      if (request.signal?.aborted || isClientAbortError(error)) {
        return clientClosedResponse();
      }
      // Server entry hasn't warmed yet (or failed to import). Don't flash an
      // error screen on the very first request — show loading and retry.
      console.warn("Server entry not ready, serving loading screen", error);
      return applySecurityHeaders(brandedLoadingResponse(request), request);
    }

    try {
      const response = await handler.fetch(request, env, ctx);
      const normalized = await normalizeCatastrophicSsrResponse(response, request);
      return applySecurityHeaders(normalized, request);
    } catch (error) {
      if (request.signal?.aborted || isClientAbortError(error)) {
        return clientClosedResponse();
      }
      console.error(error);
      return applySecurityHeaders(brandedErrorResponse(request), request);
    }
  },
};
