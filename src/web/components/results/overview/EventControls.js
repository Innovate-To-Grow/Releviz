import LifecycleConfirmDialog from "@/components/event/LifecycleConfirmDialog";
import Alert from "@/components/feedback/Alert";
import AppButton from "@/components/ui/AppButton";
import StatusBadge from "@/components/feedback/StatusBadge";
import { ArchiveIcon } from "@/components/ui/icons";
import EmailSendDialog from "@/components/email/EmailSendDialog";
import { useEventLifecycle } from "@/components/results/overview/useEventLifecycle";
import {
  shownFor,
  peopleCount,
  emailCount,
} from "@/components/results/delivery/emailPreview";

export function EventControls({
  event,
  setEvent,
  getToken,
  setDeliveryRequest,
  onReactivated,
  onEditDeadline,
}) {
  const {
    changing,
    error,
    reopen,
    setReopen,
    lifecycleSummary,
    confirming,
    setConfirming,
    confirmLifecycle,
    deadlinePassed,
    notice,
    reactivate,
    confirmReopen,
    reopenCount,
  } = useEventLifecycle({
    event,
    getToken,
    setEvent,
    onReactivated,
    setDeliveryRequest,
  });

  return (
    <section
      className="organizer-event-controls d-flex flex-wrap align-items-center gap-2 mw-100"
      aria-labelledby="organizer-lifecycle-title"
    >
      <h3 id="organizer-lifecycle-title" className="visually-hidden">
        Event controls
      </h3>
      <StatusBadge
        status={event.status}
        className="organizer-lifecycle-panel__status me-1"
      >
        {event.status || "unknown"}
      </StatusBadge>

      {event.status === "active" && (
        <AppButton
          variant="outlined"
          onClick={() => setConfirming("closed")}
          disabled={changing}
        >
          Close responses
        </AppButton>
      )}
      {["closed", "finalized", "archived"].includes(event.status) && (
        <AppButton
          variant="outlined"
          onClick={() => void reactivate()}
          disabled={changing}
        >
          Reactivate event
        </AppButton>
      )}
      {["active", "closed", "finalized"].includes(event.status) && (
        <AppButton
          variant="outlined"
          icon={<ArchiveIcon />}
          onClick={() => setConfirming("archived")}
          disabled={changing}
        >
          Archive event
        </AppButton>
      )}

      <div className="organizer-event-controls__feedback w-100 d-flex flex-column gap-2">
        {lifecycleSummary && (
          <p
            className="organizer-event-controls__lifecycle small text-secondary mb-0"
            role="status"
          >
            {lifecycleSummary}
            {deadlinePassed && onEditDeadline && (
              <>
                {" "}
                <AppButton
                  variant="text"
                  size="sm"
                  className="p-0 align-baseline"
                  onClick={onEditDeadline}
                >
                  Change deadline
                </AppButton>
              </>
            )}
          </p>
        )}
        {notice && event.status === "active" && !event.responseDeadline && (
          <p
            className="organizer-event-controls__notice small text-secondary mb-0"
            role="status"
          >
            {notice}
            {onEditDeadline && (
              <>
                {" "}
                <AppButton
                  variant="text"
                  size="sm"
                  className="p-0 align-baseline"
                  onClick={onEditDeadline}
                >
                  Set a new deadline
                </AppButton>
              </>
            )}
          </p>
        )}
        {error && (
          <Alert variant="danger" role="alert" className="py-2">
            {error}
          </Alert>
        )}
      </div>

      {confirming && (
        <LifecycleConfirmDialog
          action={confirming}
          event={event}
          busy={changing}
          onConfirm={() => void confirmLifecycle()}
          onClose={() => {
            if (!changing) setConfirming(null);
          }}
        />
      )}

      {reopen && (
        <EmailSendDialog
          title="Reopen scheduling"
          recipientCount={reopenCount}
          recipientsSummary={
            <p className="mb-0">
              {reopenCount === 1
                ? "1 person who received the confirmation will be told the meeting is canceled."
                : `${reopenCount} people who received the confirmation will be told the meeting is canceled.`}
            </p>
          }
          email={reopen.cancellation.email ?? null}
          emailNote={shownFor(reopen.cancellation.sample)}
          error={reopen.error}
          busy={reopen.busy}
          confirmTitle={`Reopen and email ${peopleCount(reopenCount)}?`}
          confirmBody={
            <p className="mb-0">
              The confirmed meeting is canceled and responses open again. Emails
              go out right away and can&apos;t be recalled.
            </p>
          }
          sendLabel={`Reopen and send ${emailCount(reopenCount)}`}
          onConfirm={confirmReopen}
          onClose={() => {
            if (!reopen.busy) setReopen(null);
          }}
        />
      )}
    </section>
  );
}
