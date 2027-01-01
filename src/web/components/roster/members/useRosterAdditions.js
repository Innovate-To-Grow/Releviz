import { useState } from "react";
import { createManagedParticipant, joinEvent } from "@/lib/api/participants";
import { fetchRosterSchedule } from "@/lib/api/roster";
import { invitationDeliveryRequest } from "@/components/roster/delivery/deliveryRequests";

export function useRosterAdditions({
  getToken,
  event,
  setEvent,
  onResultsInvalidated,
  onDeliveryRequestChange,
  query,
  listing,
  notices,
  schedule,
}) {
  const { setPage } = query;
  const { loadRoster, participantsRef } = listing;
  const { toastSuccess, toastFailure } = notices;
  const { openEditor } = schedule;

  const [addingSelf, setAddingSelf] = useState(false);

  const addPerson = async ({
    name,
    email,
    phone,
    organizerManaged,
    sendInvitation,
    idempotencyKey,
  }) => {
    let data;
    try {
      const token = await getToken();
      data = await createManagedParticipant(
        event.code,
        {
          name,
          email,
          phone,
          organizerManaged,
          idempotencyKey,
          sendInvitation,
        },
        token,
      );
    } catch (requestError) {
      if (requestError.event) setEvent?.(requestError.event);
      if (
        requestError.errorCode === "event_not_active" ||
        requestError.event?.status === "closed"
      ) {
        throw new Error(
          "This event is closed. Reactivate it before adding participants.",
        );
      }
      throw new Error(requestError.message || "Unable to add this person.");
    }
    const added = data.participant || null;
    if (!added?.id) throw new Error("The participant was added without an ID.");
    onResultsInvalidated?.();
    const autoInvitedCount = data.autoInvitedCount || 0;
    const nextDeliveryRequest = invitationDeliveryRequest(data);
    if (nextDeliveryRequest && autoInvitedCount > 0) {
      onDeliveryRequestChange?.(nextDeliveryRequest);
    }
    setPage(1);
    await loadRoster();
    return {
      participant: await rosterRowFor(added),
      alreadyExisted: data.created === false && !data.restored,
      autoInvited: autoInvitedCount > 0,
    };
  };

  // The create reply describes the member (its id is the member's, and it
  // carries none of the roster-only fields), so the person handed back to
  // the add panel is their roster row: the one on the reloaded page, or
  // else the one the schedule endpoint reads by member id.
  const rosterRowFor = async (added) => {
    const listed = participantsRef.current.find(
      (row) => row.memberId === added.id,
    );
    if (listed) return listed;
    try {
      const token = await getToken();
      const data = await fetchRosterSchedule(event.code, added.id, token);
      return data.participant || added;
    } catch {
      // They were added; the reply stands in until the row is listed.
      return added;
    }
  };

  // The organizer joins their own event like any participant; their row then
  // opens straight in the schedule editor.
  const addMyself = async () => {
    if (addingSelf) return;
    setAddingSelf(true);
    try {
      const token = await getToken();
      const data = await joinEvent(event.code, token);
      onResultsInvalidated?.();
      await loadRoster();
      if (data?.participant?.id) {
        toastSuccess("You're on the list. Your schedule is open.");
        await openEditor({
          id: data.participant.id,
          name: data.participant.name || "You",
        });
      } else toastSuccess("You're on the list.");
    } catch (requestError) {
      toastFailure(
        requestError.message || "Unable to add you as a participant.",
      );
    } finally {
      setAddingSelf(false);
    }
  };

  return { addingSelf, addPerson, addMyself };
}
