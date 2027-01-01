"use client";

import Alert from "@/components/feedback/Alert";
import AppButton from "@/components/ui/AppButton";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import Modal from "@/components/ui/Modal";
import { rosterImportStatusMessage } from "@/lib/rosterImport/status";
import { useImportSource } from "@/components/rosterImport/state/useImportSource";
import { useWorksheet } from "@/components/rosterImport/state/useWorksheet";
import { useImportSession } from "@/components/rosterImport/state/useImportSession";
import { usePreviewRows } from "@/components/rosterImport/state/usePreviewRows";
import { rowEditor } from "@/components/rosterImport/preview/rowEditor";
import { sourceActions } from "@/components/rosterImport/state/sourceActions";
import { mappingActions } from "@/components/rosterImport/state/mappingActions";
import { commitActions } from "@/components/rosterImport/state/commitActions";
import { PHASE_DESCRIPTION } from "@/components/rosterImport/steps/phases";
import { ImportFooter } from "@/components/rosterImport/steps/ImportFooter";
import { StepIndicator } from "@/components/rosterImport/steps/StepIndicator";
import { SourceStep } from "@/components/rosterImport/steps/SourceStep";
import { ColumnMapping } from "@/components/rosterImport/steps/ColumnMapping";
import { WorksheetSettings } from "@/components/rosterImport/steps/WorksheetSettings";
import { PreviewFilter } from "@/components/rosterImport/preview/PreviewFilter";
import { PreviewTable } from "@/components/rosterImport/preview/PreviewTable";
import { Pagination } from "@/components/rosterImport/preview/Pagination";
import { ImportMode } from "@/components/rosterImport/preview/ImportMode";

// The import itself never emails anyone. When it put people on the list who
// could be invited (those it added, or everyone for a rebuild), the Done
// step offers to review their invitations: the sheet closes and
// `onSendInvitations(participantIds)` asks the participant list to open its
// send dialog for them.
export default function RosterImportWizard({
  event,
  getToken,
  onEventChange,
  onCommitted,
  onSendInvitations,
  onClose,
}) {
  const source = useImportSource();

  const sheet = useWorksheet({ source });

  const session = useImportSession({
    onEventChange,
    event,
    sheet,
    onClose,
    getToken,
    onSendInvitations,
  });

  const preview = usePreviewRows({ event, sheet, session, getToken });

  const editor = rowEditor({ preview });

  const upload = sourceActions({
    source,
    sheet,
    preview,
    session,
    getToken,
    event,
  });

  const mappingStep = mappingActions({
    session,
    getToken,
    event,
    sheet,
    preview,
  });

  const commit = commitActions({
    session,
    getToken,
    event,
    sheet,
    onCommitted,
  });

  const {
    phase,
    busy,
    requestClose,
    error,
    expired,
    result,
    receipt,
    confirmingDiscard,
    confirmDiscard,
    setConfirmingDiscard,
  } = session;
  const { resetToSource } = upload;
  const { record } = sheet;
  const { pagination, changePage } = preview;

  return (
    <>
      <Modal
        size="xl"
        title="Import participants"
        description={PHASE_DESCRIPTION[phase]}
        labelledBy="roster-import-heading"
        className="import-sheet"
        busy={busy}
        onClose={requestClose}
        footer={
          <ImportFooter
            session={session}
            upload={upload}
            mappingStep={mappingStep}
            commit={commit}
            onClose={onClose}
          />
        }
      >
        <StepIndicator phase={phase} />

        {error && (
          <Alert
            variant="danger"
            role="alert"
            className="import-sheet__error mb-3"
            actions={
              expired ? (
                <AppButton
                  variant="outlined"
                  size="sm"
                  onClick={() => resetToSource()}
                >
                  Start again
                </AppButton>
              ) : null
            }
          >
            {error}
          </Alert>
        )}

        {phase === "source" && <SourceStep source={source} session={session} />}

        {phase === "mapping" && record && (
          <div className="d-flex flex-column gap-3">
            <ColumnMapping sheet={sheet} session={session} />

            <WorksheetSettings
              sheet={sheet}
              session={session}
              mappingStep={mappingStep}
              preview={preview}
            />
          </div>
        )}

        {phase === "preview" && (
          <div className="d-flex flex-column gap-3">
            <PreviewFilter sheet={sheet} preview={preview} session={session} />

            <PreviewTable preview={preview} session={session} editor={editor} />

            <Pagination
              pagination={pagination}
              disabled={busy}
              onPage={changePage}
            />

            <ImportMode sheet={sheet} session={session} event={event} />
          </div>
        )}

        {phase === "complete" && result && (
          <div className="import-sheet__done d-flex flex-column gap-3">
            <Alert variant="success" role="status">
              {rosterImportStatusMessage({ receipt, sendInvitations: false })}
            </Alert>
          </div>
        )}
      </Modal>

      {confirmingDiscard && (
        <ConfirmDialog
          title="Discard this import?"
          confirmLabel="Discard import"
          busy={busy}
          onConfirm={confirmDiscard}
          onClose={() => setConfirmingDiscard(false)}
        >
          <p className="mb-0">
            The rows you previewed and any edits are thrown away. Nothing has
            changed on the participant list.
          </p>
        </ConfirmDialog>
      )}
    </>
  );
}
