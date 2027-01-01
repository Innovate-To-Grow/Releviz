import {
  createManagedParticipant,
  deleteParticipant,
  fetchCurrentParticipant,
  fetchParticipants,
  fetchParticipantsIncludeHidden,
  joinEvent,
  unhideParticipant,
  updateParticipant,
} from "@/lib/api/participants";

export async function exerciseParticipantApi() {
  await fetchParticipants("ABC 123", "tok");
  await expect(fetchCurrentParticipant("ABC 123", "tok")).resolves.toEqual({
    participant: null,
    scheduleDataIncluded: false,
  });
  await joinEvent("ABC 123", "tok");
  await createManagedParticipant(
    "ABC 123",
    {
      name: "Temporary Person",
      email: "temp@example.com",
      idempotencyKey: "managed-key",
      sendInvitation: false,
    },
    "tok",
  );
  await updateParticipant("ABC 123", "user 1", { submitted: 1 }, "tok");
  await fetchParticipantsIncludeHidden("ABC 123", "tok");
  await unhideParticipant("ABC 123", "user 1", "tok");
  await deleteParticipant("ABC 123", "user 1", "tok");
}

export function expectManagedParticipant() {
  expect(global.fetch).toHaveBeenCalledWith(
    "/events/participants/managed?code=ABC%20123",
    expect.objectContaining({
      method: "POST",
      body: JSON.stringify({
        name: "Temporary Person",
        email: "temp@example.com",
        phone: "",
        organizerManaged: false,
        idempotencyKey: "managed-key",
        sendInvitation: false,
      }),
    }),
  );
}
