import EmailSendDialog from "@/components/email/EmailSendDialog";
import SendInvitationsDialog from "@/components/participants/actions/SendInvitationsDialog";
import { reminders } from "@/components/roster/delivery/deliveryRequests";

// The reminder dialog's lines: who gets one now and who was already
// reminded for this deadline (each only when there is someone), and who a
// run never emails.
function ReminderSummary({ wouldEnqueue, alreadyReminded }) {
  return (
    <div className="d-flex flex-column gap-2">
      <ul className="list-unstyled d-flex flex-column gap-2 mb-0 participants-send-summary">
        {wouldEnqueue > 0 && (
          <li>
            {wouldEnqueue === 1
              ? "1 invited person who hasn't submitted will get a reminder"
              : `${wouldEnqueue} invited people who haven't submitted will get a reminder`}
          </li>
        )}
        {alreadyReminded > 0 && (
          <li>
            {alreadyReminded === 1
              ? "1 was already reminded for this deadline and is skipped"
              : `${alreadyReminded} were already reminded for this deadline and are skipped`}
          </li>
        )}
      </ul>
      <p className="small text-secondary mb-0">
        People never invited, people without an email, and you are skipped.
      </p>
    </div>
  );
}

export function EmailDialogs({ dialogs, invitations, remindersState }) {
  const { sendDialog, reminderDialog, setReminderDialog } = dialogs;
  const { changeResend, confirmSend, closeSendDialog } = invitations;
  const { reminderCount, reminderSample, confirmReminders } = remindersState;

  return (
    <>
      {" "}
      {sendDialog && (
        <SendInvitationsDialog
          preview={sendDialog.preview}
          resendPreview={sendDialog.resendPreview}
          resend={sendDialog.resend}
          onResendChange={changeResend}
          error={sendDialog.error}
          busy={sendDialog.busy}
          onConfirm={confirmSend}
          onClose={() => {
            if (!sendDialog.busy) closeSendDialog(false);
          }}
        />
      )}
      {reminderDialog && (
        <EmailSendDialog
          title="Send reminders"
          recipientCount={reminderCount}
          recipientsSummary={
            <ReminderSummary
              wouldEnqueue={reminderCount}
              alreadyReminded={Number(
                reminderDialog.preview?.alreadyReminded ?? 0,
              )}
            />
          }
          email={reminderDialog.preview?.email ?? null}
          emailNote={
            reminderSample
              ? `Shown for ${reminderSample}. Each person gets their own private link.`
              : null
          }
          error={reminderDialog.error}
          busy={reminderDialog.busy}
          confirmTitle={
            reminderCount === 1
              ? "Remind 1 invited person who hasn't submitted?"
              : `Remind ${reminderCount} invited people who haven't submitted?`
          }
          confirmBody={
            <p className="mb-0">
              Emails go out right away and can&apos;t be recalled. Anyone
              already reminded since the deadline was set isn&apos;t emailed
              again.
            </p>
          }
          sendLabel={`Send ${reminders(reminderCount)}`}
          emptyMessage="Nobody needs a reminder right now."
          onConfirm={confirmReminders}
          onClose={() => {
            if (!reminderDialog.busy) setReminderDialog(null);
          }}
        />
      )}
    </>
  );
}
