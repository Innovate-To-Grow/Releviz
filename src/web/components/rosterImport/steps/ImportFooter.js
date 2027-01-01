import AppButton from "@/components/ui/AppButton";
import {
  ArrowRightIcon,
  ChevronLeftIcon,
  ImportIcon,
  SendIcon,
  WarningIcon,
} from "@/components/ui/icons";

export function ImportFooter({
  session,
  upload,
  mappingStep,
  commit,
  onClose,
}) {
  const {
    phase,
    busy,
    setPhase,
    expired,
    mode,
    invitableIds,
    reviewInvitations,
  } = session;
  const { handleSource, resetToSource } = upload;
  const { handleConfigure } = mappingStep;
  const { commitBlocker, handleCommit, commitDisabled, commitLabel } = commit;

  return phase === "source" ? (
    <AppButton
      icon={<ArrowRightIcon />}
      busy={busy}
      onClick={handleSource}
      disabled={busy}
    >
      {busy ? "Reading…" : "Continue"}
    </AppButton>
  ) : phase === "mapping" ? (
    <>
      <AppButton
        variant="outlined"
        icon={<ChevronLeftIcon />}
        onClick={() => setPhase("source")}
        disabled={busy}
      >
        Back
      </AppButton>
      <AppButton
        icon={<ArrowRightIcon />}
        busy={busy}
        onClick={handleConfigure}
        disabled={busy || expired}
      >
        {busy ? "Validating…" : "Preview rows"}
      </AppButton>
    </>
  ) : phase === "preview" ? (
    <>
      {commitBlocker && (
        <span className="import-sheet__footer-note">{commitBlocker}</span>
      )}
      <AppButton
        variant="outlined"
        icon={<ChevronLeftIcon />}
        onClick={() => setPhase("mapping")}
        disabled={busy}
      >
        Back
      </AppButton>
      <AppButton
        variant={mode === "rebuild" ? "danger-filled" : "filled"}
        icon={mode === "rebuild" ? <WarningIcon /> : <ImportIcon />}
        busy={busy}
        onClick={handleCommit}
        disabled={commitDisabled}
      >
        {commitLabel}
      </AppButton>
    </>
  ) : (
    <>
      <AppButton
        variant="outlined"
        onClick={() => resetToSource({ clearSource: true })}
      >
        Import another list
      </AppButton>
      <AppButton
        variant={invitableIds.length > 0 ? "outlined" : "filled"}
        icon={<ArrowRightIcon />}
        onClick={() => onClose?.()}
      >
        Back to participants
      </AppButton>
      {invitableIds.length > 0 && (
        <AppButton icon={<SendIcon />} onClick={reviewInvitations}>
          Review and send invitations ({invitableIds.length})…
        </AppButton>
      )}
    </>
  );
}
