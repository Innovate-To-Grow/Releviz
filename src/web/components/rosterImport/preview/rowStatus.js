// Mirrors the server's identity rule: people the organizer manages (no email
// of their own) are the same person by name, everyone else by email.
function identityKey(row) {
  const email = String(row.email || "")
    .trim()
    .toLowerCase();
  const name = String(row.name || "")
    .trim()
    .toLowerCase();
  const managed = row.organizerManaged ?? !email;
  const value = managed ? name : email;
  return value ? `${managed ? "name" : "email"}:${value}` : null;
}

function isMergedCopy(row) {
  return !row.selected && row.duplicate === "identical";
}

export function rowStatus(row, rows) {
  const key = identityKey(row);
  const samePerson = (candidate) =>
    candidate.id !== row.id && key !== null && identityKey(candidate) === key;
  if (isMergedCopy(row)) {
    const survivor = rows.find(
      (candidate) => candidate.selected && samePerson(candidate),
    );
    return {
      tone: "info",
      dimmed: true,
      text: survivor
        ? `Merged into row ${survivor.rowNumber}`
        : "Merged into an identical row",
    };
  }
  if (!row.selected) return { tone: "neutral", dimmed: true, text: "Skipped" };
  if (!row.valid) {
    return {
      tone: "danger",
      text: `Needs fixing: ${row.errors?.[0] || "check this row"}`,
    };
  }
  const merged = rows.filter(
    (candidate) => isMergedCopy(candidate) && samePerson(candidate),
  );
  if (merged.length) {
    return {
      tone: "success",
      text: `Ready, merged with ${merged.length === 1 ? "row" : "rows"} ${merged
        .map((candidate) => candidate.rowNumber)
        .join(", ")}`,
    };
  }
  return { tone: "success", text: "Ready" };
}

export function matchesShow(row, show) {
  if (show === "needs_fix") return Boolean(row.selected) && !row.valid;
  if (show === "skipped") return !row.selected;
  return true;
}
