export function queryString(values) {
  const params = new URLSearchParams();
  Object.entries(values).forEach(([key, value]) => {
    if (value === undefined || value === null || value === "") return;
    params.set(key, String(value));
  });
  return params.toString();
}

export async function jsonOrError(res) {
  if (res.ok) return res.json();
  let payload = null;
  try {
    payload = await res.json();
  } catch {
    payload = null;
  }
  const error = new Error(
    payload?.error ||
      payload?.detail ||
      (payload ? "Request failed" : `HTTP ${res.status}`),
  );
  error.status = res.status;
  error.code = payload?.errorCode || payload?.code || null;
  error.event = payload?.event || null;
  error.participant = payload?.participant || null;
  error.import = payload?.import || null;
  throw error;
}
