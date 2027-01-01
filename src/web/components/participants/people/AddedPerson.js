import Alert from "@/components/feedback/Alert";
import AppButton from "@/components/ui/AppButton";

function resultLine(result) {
  const name = result.participant?.name || "They";
  if (result.alreadyExisted)
    return `${name} is already on the list, so nothing was added.`;
  if (result.participant?.organizerManaged) return `${name} was added.`;
  if (result.autoInvited || result.invited)
    return `${name} was added and their invitation is queued.`;
  return `${name} was added. No invitation was sent.`;
}

export function AddedPerson({
  result,
  onEnterSchedule,
  onOpenPerson,
  canSendLater,
  invite,
}) {
  const added = result?.participant;

  return (
    <Alert
      variant="success"
      role="status"
      className="participants-add-panel__result"
      actions={
        <>
          {added && added.organizerManaged && !result.alreadyExisted ? (
            <AppButton
              variant="text"
              size="sm"
              className="p-0"
              onClick={() => onEnterSchedule?.(added)}
            >
              Enter their schedule
            </AppButton>
          ) : added ? (
            <AppButton
              variant="text"
              size="sm"
              className="p-0"
              onClick={() => onOpenPerson?.(added)}
            >
              Open
            </AppButton>
          ) : null}
          {canSendLater && (
            <AppButton
              variant="text"
              size="sm"
              className="p-0"
              onClick={() => void invite(added)}
            >
              Send invitation
            </AppButton>
          )}
        </>
      }
    >
      {resultLine(result)}
    </Alert>
  );
}
