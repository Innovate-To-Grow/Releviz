export function invitationDeliveryRequest(data) {
  if (data?.deliveryRequest) return data.deliveryRequest;
  if (!data?.deliveryRequestId) return null;
  return {
    id: data.deliveryRequestId,
    operation: "invitation",
    recipientCount: data.recipientCount || 0,
    delivery: data.delivery || {},
  };
}

export function reminderDeliveryRequest(data) {
  if (data?.deliveryRequest) return data.deliveryRequest;
  if (!data?.deliveryRequestId) return null;
  return {
    id: data.deliveryRequestId,
    operation: "reminder",
    recipientCount: data.recipientCount,
    delivery: data.delivery,
  };
}

// The counts the send dialog shows, from a preview reply, with the email
// the first recipient would get and who that is.
export function previewFromResponse(data) {
  const skipped = data?.skipped || {};
  return {
    willSend: data?.willSend ?? 0,
    alreadyInvited: skipped.alreadyInvited ?? 0,
    noEmail: skipped.noEmail ?? 0,
    inFlight: skipped.inFlight ?? 0,
    organizer: skipped.organizer ?? 0,
    total: data?.requestedCount ?? 0,
    email: data?.email ?? null,
    sample: data?.sample ?? null,
  };
}

export const reminders = (count) =>
  `${count} ${count === 1 ? "reminder" : "reminders"}`;

// What a reminder run did, in the dialog's terms. The run's request also
// lists people already reminded for this deadline (its `recipientCount`),
// whose existing reminder is reused, so the count queued is `enqueued` and
// the rest were skipped.
export function reminderResultMessage(data) {
  const queued = Number(data?.enqueued) || 0;
  const skipped = Number(data?.deduplicated) || 0;
  const message = `Queued ${reminders(queued)}.`;
  return skipped > 0
    ? `${message} Skipped ${skipped} already reminded.`
    : message;
}

// The delivery card sits above the workspace sections.
export function scrollToDelivery() {
  document
    .querySelector(".organizer-workspace__delivery")
    ?.scrollIntoView?.({ behavior: "smooth", block: "start" });
}
