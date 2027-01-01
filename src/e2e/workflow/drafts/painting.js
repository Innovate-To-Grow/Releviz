const { expect } = require("@playwright/test");
const { readSession } = require("../../helpers/account");
const { apiJson } = require("../../helpers/events");
const { readParticipant } = require("./participant");
const { findInvitation } = require("../../workspace/email");

async function paintInitialDraft({ attendee, request, fixture }) {
  const { participantPage } = attendee;
  const { eventCode, eventDefinition, organizerSession, participantEmail } =
    fixture;

  const participantSession = await readSession(participantPage);
  const participantState = await apiJson(
    request,
    "GET",
    `/events/participants?code=${eventCode}`,
    participantSession.access,
  );
  expect(participantState.response.status()).toBe(200);
  const initialParticipant = participantState.payload.participants.find(
    (participant) => participant.id === participantSession.user.id,
  );
  expect(initialParticipant).toBeTruthy();

  const savedStatus = participantPage.getByText(
    "Draft saved. Submit when you are ready.",
  );
  const allSlotIndexes = eventDefinition.slotGroups.flatMap((group) =>
    group.slots.map((slot) => slot.index),
  );
  expect(allSlotIndexes.length).toBeGreaterThan(3);
  const [
    touchSlotIndex,
    keyboardSlotIndex,
    serverSlotIndex,
    conflictLocalSlotIndex,
  ] = allSlotIndexes;
  const availabilityGrid = participantPage.getByRole("grid", {
    name: "Availability",
  });
  const cell = (index) =>
    availabilityGrid.locator(`[data-cell-idx="${index}"]`);
  const arrowTargetIndex = eventDefinition.slotGroups[1]?.slots[0]?.index;
  expect(arrowTargetIndex).toBeDefined();
  const beforeUnloadIsBlocked = () =>
    participantPage.evaluate(() => {
      const event = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    });

  await participantPage
    .getByRole("button", { name: "Apply Available to all" })
    .click();
  await expect(participantPage.getByText("Saving draft…")).toBeVisible();
  await expect(savedStatus).toBeVisible();
  let currentParticipant = await readParticipant(
    request,
    eventCode,
    participantSession,
  );
  expect(
    currentParticipant.availabilityInperson.every((value) => value === 1),
  ).toBe(true);
  expect(currentParticipant.submitted).toBe(0);
  const registeredInvitation = await findInvitation(
    request,
    eventCode,
    organizerSession,
    participantEmail,
  );
  expect(registeredInvitation.status).toBe("draft_saved");
  expect(registeredInvitation.draftSavedAt).toBeTruthy();

  await participantPage.getByRole("button", { name: "Mark all Busy" }).click();
  await expect(participantPage.getByText("Saving draft…")).toBeVisible();
  await expect(savedStatus).toBeVisible();
  currentParticipant = await readParticipant(
    request,
    eventCode,
    participantSession,
  );
  expect(
    currentParticipant.availabilityInperson.every((value) => value === 0),
  ).toBe(true);

  await cell(touchSlotIndex).tap();
  await expect(participantPage.getByText("Saving draft…")).toBeVisible();
  await expect(savedStatus).toBeVisible();
  expect(await beforeUnloadIsBlocked()).toBe(false);
  currentParticipant = await readParticipant(
    request,
    eventCode,
    participantSession,
  );
  expect(currentParticipant.availabilityInperson[touchSlotIndex]).toBe(1);
  expect(currentParticipant.submitted).toBe(0);
  expect(currentParticipant.version).toBeGreaterThan(
    initialParticipant.version,
  );

  await participantPage.reload();
  await expect(
    participantPage.getByText(/Welcome, Pat Participant/),
  ).toBeVisible();
  await expect(cell(touchSlotIndex)).toHaveAttribute("aria-selected", "true");

  return {
    availabilityGrid,
    cell,
    arrowTargetIndex,
    participantSession,
    keyboardSlotIndex,
    beforeUnloadIsBlocked,
    savedStatus,
    serverSlotIndex,
    conflictLocalSlotIndex,
  };
}

module.exports = { paintInitialDraft };
