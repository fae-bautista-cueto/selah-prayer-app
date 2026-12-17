// Captures the original Error out-of-band so server.ts can recover the stack
// when h3 has already swallowed the throw into a generic 500 Response.

let lastCapturedError: { error: unknown; at: number } | undefined;
const TTL_MS = 5_000;

/**
 * Returns true when an error represents a benign client disconnect / request
 * cancellation (e.g. browser navigation, reload, or dev-server restart) rather
 * than an application failure.
 */
export function isClientAbortError(error: unknown, depth = 0): boolean {
  if (!error || depth > 5) return false;

  if (typeof error === "string") {
    const lower = error.toLowerCase();
    return lower === "aborted" || lower.includes("error: aborted") || lower.includes("econnreset");
  }

  if (typeof error === "object") {
    const rec = error as {
      name?: unknown;
      message?: unknown;
      code?: unknown;
      cause?: unknown;
    };
    const name = typeof rec.name === "string" ? rec.name : "";
    const message = typeof rec.message === "string" ? rec.message.toLowerCase() : "";
    const code = typeof rec.code === "string" ? rec.code : "";

    if (
      name === "AbortError" ||
      code === "ECONNRESET" ||
      code === "EPIPE" ||
      code === "ERR_STREAM_PREMATURE_CLOSE" ||
      code === "ABORT_ERR" ||
      message === "aborted" ||
      message === "the operation was aborted." ||
      message.includes("client closed") ||
      message.includes("premature close")
    ) {
      return true;
    }

    if (rec.cause && isClientAbortError(rec.cause, depth + 1)) {
      return true;
    }
  }

  return false;
}

function record(error: unknown) {
  if (isClientAbortError(error)) return;
  lastCapturedError = { error, at: Date.now() };
}

const CAPTURE_INSTALLED_KEY = "__selah_error_capture_installed__";
const g = globalThis as Record<string, unknown>;

if (!g[CAPTURE_INSTALLED_KEY]) {
  g[CAPTURE_INSTALLED_KEY] = true;

  if (typeof globalThis.addEventListener === "function") {
    globalThis.addEventListener("error", (event) => record((event as ErrorEvent).error ?? event));
    globalThis.addEventListener("unhandledrejection", (event) =>
      record((event as PromiseRejectionEvent).reason),
    );
  }

  if (typeof process !== "undefined" && typeof process.on === "function") {
    process.on("unhandledRejection", (reason) => {
      record(reason);
    });
  }
}

export function consumeLastCapturedError(): unknown {
  if (!lastCapturedError) return undefined;
  if (Date.now() - lastCapturedError.at > TTL_MS) {
    lastCapturedError = undefined;
    return undefined;
  }
  const { error } = lastCapturedError;
  lastCapturedError = undefined;
  return error;
}
