export async function eventMutationError(res) {
  try {
    const body = await res.json();
    const error = new Error(body.error || body.detail || "Request failed");
    error.status = res.status;
    error.event = body.event || null;
    error.requiresResponseReset = Boolean(body.requiresResponseReset);
    error.participantCount = body.participantCount || 0;
    error.retryable = Boolean(body.retryable);
    return error;
  } catch {
    const error = new Error(`HTTP ${res.status}`);
    error.status = res.status;
    return error;
  }
}

function payloadMessage(payload, status) {
  if (typeof payload === "string" && payload.trim()) return payload.trim();
  if (!payload || typeof payload !== "object") return `HTTP ${status}`;
  if (typeof payload.error === "string" && payload.error) return payload.error;
  if (typeof payload.detail === "string" && payload.detail)
    return payload.detail;
  const firstKey = Object.keys(payload)[0];
  const firstValue = firstKey ? payload[firstKey] : null;
  if (Array.isArray(firstValue)) return firstValue.join(" ");
  if (typeof firstValue === "string" && firstValue) return firstValue;
  return "Request failed";
}

export async function rosterMutationError(res) {
  let payload = null;
  if (typeof res.text === "function") {
    try {
      const text = await res.text();
      if (text) {
        try {
          payload = JSON.parse(text);
        } catch {
          payload = text;
        }
      }
    } catch {
      payload = null;
    }
  } else {
    try {
      payload = await res.json();
    } catch {
      payload = null;
    }
  }

  const metadata = payload && typeof payload === "object" ? payload : null;
  const error = new Error(payloadMessage(payload, res.status));
  error.status = res.status;
  error.errorCode = metadata?.errorCode ?? metadata?.code ?? null;
  error.event = metadata?.event ?? null;
  error.participant = metadata?.participant ?? null;
  error.payload = payload;
  return error;
}

export function retryAfterSeconds(response, payload) {
  const header = response.headers?.get("Retry-After");
  if (header?.trim()) {
    const value = header.trim();
    const seconds = /^\d+(\.\d+)?$/.test(value)
      ? Number(value)
      : (Date.parse(value) - Date.now()) / 1000;
    if (Number.isFinite(seconds) && seconds >= 0) return Math.ceil(seconds);
  }
  const fallback = payload?.retry_after;
  if (
    (typeof fallback === "number" || typeof fallback === "string") &&
    String(fallback).trim() &&
    Number.isFinite(Number(fallback)) &&
    Number(fallback) >= 0
  ) {
    return Math.ceil(Number(fallback));
  }
  return undefined;
}
