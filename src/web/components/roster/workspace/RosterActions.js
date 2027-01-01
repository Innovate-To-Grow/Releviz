import AppButton from "@/components/ui/AppButton";
import { ImportIcon } from "@/components/ui/icons";
import EmailMenu from "@/components/participants/actions/EmailMenu";
import { reminderNextAt } from "@/lib/roster/participants";

export function RosterActions({
  access,
  listing,
  event,
  remindersState,
  inviteAll,
  dialogs,
}) {
  const { mutable, now, lockReason } = access;
  const { overall } = listing;
  const { reminderBusy, previewReminders } = remindersState;
  const { notInvitedCount, inviteEveryoneNotInvited } = inviteAll;
  const { setOpenPanel } = dialogs;

  return (
    <div
      className="d-flex flex-wrap gap-2"
      role="group"
      aria-label="Participant actions"
    >
      {mutable && (
        <EmailMenu
          notInvitedCount={notInvitedCount}
          remindCount={Number(overall?.remindable ?? 0)}
          reminders={{
            enabled: Boolean(event.remindersEnabled),
            nextAt: reminderNextAt(event, now),
            timezone: event.timezone,
          }}
          disabled={reminderBusy}
          onInviteAll={inviteEveryoneNotInvited}
          onSendReminders={() => void previewReminders()}
        />
      )}
      <AppButton
        variant="outlined"
        icon={<ImportIcon />}
        disabled={!mutable}
        title={lockReason || undefined}
        onClick={() => setOpenPanel({ type: "import" })}
      >
        Import
      </AppButton>
      <AppButton
        disabled={!mutable}
        title={lockReason || undefined}
        onClick={() => setOpenPanel({ type: "add" })}
      >
        + Add person
      </AppButton>
    </div>
  );
}
