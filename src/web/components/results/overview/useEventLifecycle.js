import useDeadlinePassed from "@/lib/events/useDeadlinePassed";
import { useState } from "react";
import { previewEventLifecycle, updateEventLifecycle } from "@/lib/api/events";

export function useEventLifecycle({
  event,
  getToken,
  setEvent,
  onReactivated,
  setDeliveryRequest,
}) {
  const [changing, setChanging] = useState(false);
  const [error, setError] = useState("");
  // "closed" | "archived" while the consequences of that change are put to
  // the organizer.
  const [confirming, setConfirming] = useState(null);
  // What a reactivation did beyond reopening, shown until the next change.
  const [notice, setNotice] = useState("");
  // { cancellation, busy, error } while the cancellation emails reopening a
  // confirmed meeting sends are reviewed.
  const [reopen, setReopen] = useState(null);
  const deadlinePassed = useDeadlinePassed(event);
  const lifecycleSummary = lifecycleSummaryOf(event, deadlinePassed);

  // Reactivating past the old deadline clears it, as an active event needs
  // a deadline ahead of it.
  const deadlineFor = (nextStatus) =>
    nextStatus === "active" &&
    event.responseDeadline &&
    Date.parse(event.responseDeadline) <= Date.now()
      ? null
      : event.responseDeadline || undefined;

  // Makes the change; a failure is the caller's to show.
  const applyLifecycle = async (nextStatus) => {
    const token = await getToken();
    const deadline = deadlineFor(nextStatus);
    const data = await updateEventLifecycle(
      event.code,
      {
        status: nextStatus,
        expectedVersion: event.version,
        responseDeadline: deadline,
      },
      token,
    );
    setEvent(data.event);
    setNotice(
      deadline === null && event.responseDeadline
        ? "Responses are open again. The old deadline had passed, so it was removed."
        : "",
    );
    if (nextStatus === "active") onReactivated?.();
    if (data.cancellationDeliveryRequestId) {
      setDeliveryRequest({
        id: data.cancellationDeliveryRequestId,
        operation: "final_cancellation",
        recipientCount: data.cancellationEnqueued || 0,
        delivery: {
          total: data.cancellationEnqueued || 0,
          pending: data.cancellationEnqueued || 0,
        },
      });
    }
  };

  const changeLifecycle = async (nextStatus) => {
    setChanging(true);
    setError("");
    try {
      await applyLifecycle(nextStatus);
    } catch (requestError) {
      setError(requestError.message || "Unable to change the event status.");
    } finally {
      setChanging(false);
    }
  };

  const confirmLifecycle = async () => {
    await changeLifecycle(confirming);
    setConfirming(null);
  };

  // Reopening an event that holds a confirmed meeting cancels it and emails
  // everyone the confirmation reached, so those emails are reviewed and
  // confirmed first. With nobody to tell, it reopens at once.
  const reactivate = async () => {
    if (event.status === "finalized" || event.finalMeeting) {
      setChanging(true);
      setError("");
      try {
        const token = await getToken();
        const data = await previewEventLifecycle(
          event.code,
          { status: "active", responseDeadline: deadlineFor("active") },
          token,
        );
        const cancellation = data?.cancellation;
        if (Number(cancellation?.recipientCount || 0) > 0) {
          setReopen({ cancellation, busy: false, error: "" });
          return;
        }
      } catch (requestError) {
        setError(
          requestError.message ||
            "Unable to check who would be told the meeting is canceled.",
        );
        return;
      } finally {
        setChanging(false);
      }
    }
    await changeLifecycle("active");
  };

  // A failed reopening stays on the confirmation with its error.
  const confirmReopen = async () => {
    setReopen((current) => ({ ...current, busy: true, error: "" }));
    try {
      await applyLifecycle("active");
      setReopen(null);
    } catch (requestError) {
      setReopen((current) => ({
        ...current,
        busy: false,
        error: requestError.message || "Unable to reopen scheduling.",
      }));
    }
  };

  const reopenCount = Number(reopen?.cancellation?.recipientCount || 0);

  return {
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
  };
}

// What each lifecycle state means for responses, shown beside the controls
// from first paint rather than only as a toast after a change.
const LIFECYCLE_SUMMARIES = {
  active: "This event is active and accepting responses.",
  closed: "Responses are now closed.",
  finalized:
    "The meeting is finalized. Reactivate the event to collect new responses.",
  archived: "This event is archived.",
};

// An active event past its deadline still reads "active", but nobody can
// respond, so the sentence says so rather than promising responses.
function lifecycleSummaryOf(event, deadlinePassed) {
  if (deadlinePassed) {
    return "The response deadline has passed, so people can no longer respond.";
  }
  if (event.status === "archived" && event.finalMeeting) {
    return "This event is archived. The confirmed meeting still stands.";
  }
  return LIFECYCLE_SUMMARIES[event.status] || "";
}
