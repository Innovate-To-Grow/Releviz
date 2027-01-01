const { expect } = require("@playwright/test");
const { assertDatabaseState } = require("../../database/scheduling");
const {
  recomputeEventResults,
  dispatchEmailJobs,
} = require("../../helpers/backend");
const { openRecommendedTimes } = require("../../helpers/controls");
const { latestEmailFor } = require("../../helpers/email");
const { BACKEND_URL } = require("../../helpers/environment");
const { apiJson } = require("../../helpers/events");
const {
  reviewEmail,
  textLine,
  continueToConfirm,
} = require("../../workspace/email");
const { LIVE_SYNC_TIMEOUT_MS } = require("../../workspace/participants");
const { waitForAttendanceReview } = require("../../workspace/results");

async function confirmReplacement({
  fixture,
  page,
  confirmation,
  request,
  response,
  submitted,
  lifecycle,
  attendee,
}) {
  const {
    eventCode,
    manualEmail,
    eventName,
    organizerSession,
    participantEmail,
    organizerEmail,
  } = fixture;
  const { previewedWhen, finalizationDeliveryProgress, calendarUid } =
    confirmation;
  const { participantSession } = response;
  const { schedule } = submitted;
  const { organizerParticipantVersion } = lifecycle;
  const { participantContext } = attendee;

  recomputeEventResults(eventCode);
  await openRecommendedTimes(page);
  const candidateButtons = page.getByRole("button", {
    name: "Choose this time",
  });
  await expect(candidateButtons.first()).toBeVisible();
  // The participant's free 09:00–11:00 tiles into two hours; the half-hour
  // shifts in between overlap them, so they are not listed again.
  await expect(candidateButtons).toHaveCount(2);
  await candidateButtons.nth(1).click();
  // The Finalize step re-keys on a new selection: wait for the new pick to
  // land before driving its buttons. The chosen chip keeps focus.
  await expect(
    page.locator("details.organizer-recommended-times .ranked-chip").nth(1),
  ).toBeFocused();
  await expect(page.locator("#organizer-finalize")).toContainText(
    "Recommended #2",
  );
  await waitForAttendanceReview(page);
  // The review follows the new pick: its confirmation is for Recommended #2.
  await page
    .locator("#organizer-finalize")
    .getByRole("button", { name: "Finalize meeting" })
    .click();
  const secondFinalizeDialog = page.getByRole("dialog", {
    name: "Finalize meeting",
  });
  const secondConfirmation = await reviewEmail(secondFinalizeDialog, {
    summary: [
      "2 invited people will receive the confirmation and a calendar invitation.",
    ],
    to: manualEmail,
    subject: `Confirmed: ${eventName}`,
    attachments: `releviz-${eventCode}-final.ics`,
    heading: "Meeting confirmed",
  });
  const reviewedSecondWhen = textLine(secondConfirmation.text, "When: ");
  expect(reviewedSecondWhen).toBeTruthy();
  expect(reviewedSecondWhen).not.toBe(previewedWhen);
  const finalizeSecond = await continueToConfirm(
    secondFinalizeDialog,
    "Finalize and email 2 people?",
    "Finalize and send 2 emails",
  );
  const secondFinalStartedAt = Date.now() - 1000;
  const secondFinalResponsePromise = page.waitForResponse(
    (response) =>
      response.request().method() === "PUT" &&
      response.url().includes(`/events/finalization?code=${eventCode}`),
  );
  await finalizeSecond.click();
  expect((await secondFinalResponsePromise).status()).toBe(202);
  await expect(secondFinalizeDialog).toHaveCount(0);
  await expect(
    page.getByText(
      "The meeting is finalized and calendar invitations are queued.",
    ),
  ).toBeVisible();
  dispatchEmailJobs();
  await expect(finalizationDeliveryProgress.getByText("2 sent")).toBeVisible({
    timeout: LIVE_SYNC_TIMEOUT_MS,
  });
  const reconfirmedEvent = await apiJson(
    request,
    "GET",
    `/events?code=${eventCode}`,
    organizerSession.access,
  );
  expect(reconfirmedEvent.payload.event.finalMeeting.calendarUid).toBe(
    calendarUid,
  );
  expect(reconfirmedEvent.payload.event.finalMeeting.calendarSequence).toBe(2);
  const reconfirmation = await latestEmailFor(
    participantEmail,
    secondFinalStartedAt,
    (body) =>
      body.includes("The final meeting time") && body.includes("SEQUENCE:2"),
  );
  expect(reconfirmation).toContain(`UID:${calendarUid}`);
  expect(reconfirmation).toContain(reviewedSecondWhen);

  const finalizedLock = await apiJson(
    request,
    "PUT",
    `/events/participants/update?code=${eventCode}&participantId=${participantSession.user.id}`,
    participantSession.access,
    {
      availabilityInperson: schedule,
      expectedVersion: organizerParticipantVersion,
    },
  );
  expect(finalizedLock.response.status()).toBe(409);
  const participantCalendar = await request.get(
    `${BACKEND_URL}/events/finalization/calendar?code=${eventCode}`,
    {
      headers: { Authorization: `Bearer ${participantSession.access}` },
    },
  );
  expect(participantCalendar.status()).toBe(200);
  expect(await participantCalendar.text()).toContain(`UID:${calendarUid}`);

  assertDatabaseState({
    code: eventCode,
    organizer_id: organizerSession.user.id,
    participant_id: participantSession.user.id,
    organizer_email: organizerEmail,
    participant_email: participantEmail,
    manual_email: manualEmail,
    final_starts_at: reconfirmedEvent.payload.event.finalMeeting.startsAt,
    calendar_uid: calendarUid,
  });
  await participantContext.close();
}

module.exports = { confirmReplacement };
