// A reconnect frame this soon after opening means the server is turning
// streams over faster than it should (a token that will not refresh, say),
// so the client waits its backoff instead of reopening at once.
const RECONNECT_AT_ONCE_MS = 5000;

// A connection that lasted this long shows the server is healthy again, so
// the backoff starts over from the initial wait once it ends.
const STABLE_CONNECTION_MS = 30000;

// Bounds on the `Retry-After` a declined stream may ask for, in seconds.
const RETRY_AFTER_MIN_S = 1;

const RETRY_AFTER_MAX_S = 900;

export function streamBackoff(backoffMs, random) {
  let backoff = backoffMs.initial;

  // Jitter retries so connections interrupted together do not return together.
  function next() {
    const wait = Math.round(backoff * (0.75 + random() * 0.5));
    backoff = Math.min(backoff * 2, backoffMs.max);
    return wait;
  }

  function afterStream(outcome, lived, down) {
    if (lived >= STABLE_CONNECTION_MS) backoff = backoffMs.initial;
    if (outcome !== "reconnect") return down(outcome);
    return lived >= RECONNECT_AT_ONCE_MS ? 0 : next();
  }

  return { next, afterStream };
}

// How long a declined stream keeps the client away: the `Retry-After`
// header's seconds, kept within reason, or the default when the header
// is missing or is not a whole number of seconds.
export function retryAfterWait(response, unavailableMs) {
  const header = response.headers.get("retry-after") || "";
  if (!/^\d+$/.test(header)) return unavailableMs;
  const seconds = Number(header);
  return (
    Math.min(Math.max(seconds, RETRY_AFTER_MIN_S), RETRY_AFTER_MAX_S) * 1000
  );
}
