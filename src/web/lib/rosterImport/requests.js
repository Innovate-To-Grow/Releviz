import { API_BASE, apiFetch } from "@/lib/api/config";
import { jsonOrError, queryString } from "@/lib/roster/requests";

export async function createRosterImport(code, source, token) {
  const isFile = source?.file instanceof Blob;
  const body = isFile
    ? (() => {
        const form = new FormData();
        form.append("file", source.file);
        return form;
      })()
    : JSON.stringify({
        sourceType: "paste",
        pastedText: source?.pastedText || "",
      });
  const res = await apiFetch(
    `${API_BASE}/events/roster-imports?code=${encodeURIComponent(code)}`,
    {
      method: "POST",
      ...(isFile ? {} : { headers: { "Content-Type": "application/json" } }),
      body,
    },
    token,
  );
  return jsonOrError(res);
}

export async function configureRosterImport(code, importId, payload, token) {
  const res = await apiFetch(
    `${API_BASE}/events/roster-imports/${encodeURIComponent(importId)}?code=${encodeURIComponent(code)}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
    token,
  );
  return jsonOrError(res);
}

export async function fetchRosterImportRows(
  code,
  importId,
  { page = 1, pageSize = 50, show } = {},
  token,
) {
  const query = queryString({ code, page, pageSize, show });
  const res = await apiFetch(
    `${API_BASE}/events/roster-imports/${encodeURIComponent(importId)}/rows?${query}`,
    {},
    token,
  );
  return jsonOrError(res);
}

export async function commitRosterImport(code, importId, payload, token) {
  const res = await apiFetch(
    `${API_BASE}/events/roster-imports/${encodeURIComponent(importId)}/commit?code=${encodeURIComponent(code)}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
    token,
  );
  return jsonOrError(res);
}

export async function cancelRosterImport(code, importId, token) {
  const res = await apiFetch(
    `${API_BASE}/events/roster-imports/${encodeURIComponent(importId)}?code=${encodeURIComponent(code)}`,
    { method: "DELETE" },
    token,
  );
  return jsonOrError(res);
}
