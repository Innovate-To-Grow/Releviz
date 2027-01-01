import { commitRosterImport } from "@/lib/api/roster";
import { count, people } from "@/components/rosterImport/state/summary";

export function commitActions({
  session,
  getToken,
  event,
  sheet,
  onCommitted,
}) {
  const {
    setError,
    getCommitKey,
    setBusy,
    mode,
    confirmationCode,
    setResult,
    setPhase,
    failWith,
    busy,
    expired,
  } = session;
  const { record, counts } = sheet;

  const handleCommit = async () => {
    setError("");
    const idempotencyKey = getCommitKey();
    setBusy(true);
    try {
      const token = await getToken();
      const data = await commitRosterImport(
        event.code,
        record.id,
        {
          mode,
          idempotencyKey,
          // Invitations are reviewed and sent from the participant list.
          sendInvitations: false,
          ...(mode === "rebuild" ? { confirmationCode } : {}),
        },
        token,
      );
      const committed = { ...data, sendInvitations: false };
      setResult(committed);
      setPhase("complete");
      onCommitted?.(committed);
    } catch (requestError) {
      failWith(requestError, "Unable to commit this import.");
    } finally {
      setBusy(false);
    }
  };

  const codeConfirmed =
    mode !== "rebuild" ||
    confirmationCode.trim().toUpperCase() === String(event.code).toUpperCase();
  const commitBlocker =
    counts.needsFix > 0
      ? `Fix or skip ${count(counts.needsFix, "row")} to continue.`
      : counts.ready === 0
        ? "Select at least one row."
        : "";
  const commitDisabled =
    busy || expired || Boolean(commitBlocker) || !codeConfirmed;
  const commitLabel = busy
    ? "Importing…"
    : mode === "rebuild"
      ? `Replace the list with ${people(counts.ready)}`
      : `Import ${people(counts.ready)}`;

  return { handleCommit, commitBlocker, commitDisabled, commitLabel };
}
