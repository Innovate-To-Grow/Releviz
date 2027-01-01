import EmailSendDialog from "@/components/email/EmailSendDialog";
import {
  shownFor,
  peopleCount,
  emailCount,
} from "@/components/results/delivery/emailPreview";

export function FinalizeDialog({
  finalizeDialog,
  confirmationRecipients,
  confirming,
  confirm,
  setFinalizeDialog,
}) {
  return (
    <>
      {finalizeDialog && (
        // Finalizing is allowed with nobody to email (`allowEmpty`): the
        // review then says so and the confirmation sends nothing.
        <EmailSendDialog
          title="Finalize meeting"
          recipientCount={confirmationRecipients}
          recipientsSummary={
            confirmationRecipients > 0 && (
              <p className="mb-0">
                {confirmationRecipients === 1
                  ? "1 invited person will receive the confirmation and a calendar invitation."
                  : `${confirmationRecipients} invited people will receive the confirmation and a calendar invitation.`}
              </p>
            )
          }
          email={finalizeDialog.email}
          emailNote={shownFor(finalizeDialog.sample)}
          error={finalizeDialog.error}
          busy={confirming}
          allowEmpty
          emptyMessage="Nobody has been invited by email, so no confirmation emails will be sent."
          confirmTitle={
            confirmationRecipients > 0
              ? `Finalize and email ${peopleCount(confirmationRecipients)}?`
              : "Finalize without emailing anyone?"
          }
          confirmBody={
            confirmationRecipients > 0 ? undefined : (
              <p className="mb-0">
                The meeting time is confirmed and responses close. You can
                download the calendar invitation afterwards.
              </p>
            )
          }
          sendLabel={
            confirmationRecipients > 0
              ? `Finalize and send ${emailCount(confirmationRecipients)}`
              : "Finalize meeting"
          }
          onConfirm={confirm}
          onClose={() => {
            if (!confirming) setFinalizeDialog(null);
          }}
        />
      )}
    </>
  );
}
