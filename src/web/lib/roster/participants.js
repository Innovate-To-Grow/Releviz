import { peopleCount } from "@/lib/roster/selection";

export {
  UNGROUPED,
  RESPONSE_FILTER_OPTIONS,
  responseFilterKey,
  responseFilterParams,
  filterChips,
  activeRosterFilter,
} from "@/lib/roster/filters";
export {
  describeSelection,
  buildGroupUpdates,
  peopleCount,
  pickerStateFromRows,
  mixedPickerState,
  groupPanelRows,
} from "@/lib/roster/selection";
export {
  nameEditable,
  detailsEditable,
  nameError,
  emailError,
  phoneError,
  weightError,
  groupNameError,
} from "@/lib/roster/validation";

export function invitationBadge(participant) {
  if (participant.isOrganizer)
    return { status: "neutral", label: "—", plain: true };
  if (participant.organizerManaged)
    return { status: "neutral", label: "No email", plain: true };
  if (participant.invitationDelivery === "failed")
    return { status: "danger", label: "Failed" };
  if (participant.invitationDelivery === "queued")
    return { status: "info", label: "Sending…" };
  if (participant.invitationStatus === "accepted")
    return { status: "accepted", label: "Accepted" };
  if (participant.invitationStatus === "sent")
    return { status: "sent", label: "Sent" };
  return { status: "not-sent", label: "Not sent" };
}

// The Response column's one badge: the answer once there is one, otherwise
// how far the invitation got. People nobody invites have no invitation state,
// and neither does anyone in an open-link event who never got one.
export function responseBadge(participant, { openLink = false } = {}) {
  if (participant.submitted) return { status: "submitted", label: "Submitted" };
  if (participant.isOrganizer || participant.organizerManaged)
    return { status: "not-submitted", label: "Not submitted" };
  if (participant.invitationDelivery === "failed")
    return { status: "danger", label: "Invite failed" };
  if (participant.invitationDelivery === "queued")
    return { status: "info", label: "Sending invite…" };
  if (participant.invitationStatus === "accepted")
    return { status: "draft", label: "Started" };
  if (participant.invitationStatus === "sent")
    return { status: "sent", label: "Invited" };
  if (openLink) return { status: "not-submitted", label: "Not submitted" };
  return { status: "not-sent", label: "Not invited" };
}

// The person panel's one-line explanation of how this row is answered.
export function accountLine(participant) {
  if (participant.isOrganizer) return "Your own row.";
  if (participant.organizerManaged)
    return "No email of their own. You enter their schedule.";
  if (participant.accountAccess === "temporary")
    return "Invited by email. Signs in with their link, no account.";
  if (participant.canOrganizerEditAvailability)
    return "Has a Releviz account. You can enter their schedule until they answer themselves.";
  return "Answers with their own account.";
}

export function formatWeight(weight) {
  const number = Number(weight);
  if (!Number.isFinite(number)) return "";
  return String(Number(number.toFixed(4)));
}

// Second line of a row: how to reach the person (never the organizer's filing
// address for someone with no email of their own) plus the exceptions worth a
// glance: an unusual weight and being left out of the results.
export function contactLine(participant) {
  const tags = [];
  const weight = Number(participant.weight ?? 1);
  if (weight !== 1) tags.push(`Weight ${formatWeight(weight)}`);
  if (participant.included === false) tags.push("Left out of results");

  let text;
  if (participant.isOrganizer) text = "From your account";
  else if (participant.organizerManaged)
    text = "No email · you enter their schedule";
  else
    text = [participant.email, participant.phone]
      .filter((part) => Boolean(part && String(part).trim()))
      .join(" · ");
  return { text, tags };
}

// The toast after a send: how many were queued and, when any, who was
// skipped and why.
export function invitationToast({ queuedCount = 0, skipped = null } = {}) {
  const queued = `Queued ${queuedCount} ${queuedCount === 1 ? "invitation" : "invitations"}.`;
  const parts = [];
  const alreadyInvited = Number(skipped?.alreadyInvited || 0);
  const noEmail = Number(skipped?.noEmail || 0);
  if (alreadyInvited) parts.push(`${alreadyInvited} already invited`);
  if (noEmail) parts.push(`${noEmail} without an email`);
  return parts.length ? `${queued} Skipped ${parts.join(" and ")}.` : queued;
}

// When the next automatic reminder goes out: `reminderHoursBefore` hours
// before the response deadline, while reminders are on, the event is active
// and that moment is still ahead.
export function reminderNextAt(event, now = Date.now()) {
  if (
    !event?.remindersEnabled ||
    event.status !== "active" ||
    !event.responseDeadline
  )
    return null;
  const deadline = Date.parse(event.responseDeadline);
  const hours = Number(event.reminderHoursBefore);
  if (!Number.isFinite(deadline) || !Number.isFinite(hours)) return null;
  const at = deadline - hours * 3600000;
  return at > now ? new Date(at).toISOString() : null;
}

// The section's summary line under the Participants heading.
export function countsLine({
  total = 0,
  shown = 0,
  submitted = 0,
  notSubmitted = 0,
  groups = 0,
  filtering = false,
} = {}) {
  const first = filtering
    ? `Showing ${shown} of ${total} people`
    : peopleCount(total);
  return `${first} · ${submitted} submitted · ${notSubmitted} not submitted · ${groups} ${groups === 1 ? "group" : "groups"}`;
}
