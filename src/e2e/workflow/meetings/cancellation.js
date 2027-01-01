const { expect } = require("@playwright/test");
const { dispatchEmailJobs } = require("../../helpers/backend");
const { latestEmailFor } = require("../../helpers/email");
const { apiJson } = require("../../helpers/events");
const {
  reviewEmail,
  continueToConfirm,
  expectDeliveredAsPreviewed,
} = require("../../workspace/email");
const { LIVE_SYNC_TIMEOUT_MS } = require("../../workspace/participants");

async function cancelMeeting({ page, fixture, request, confirmation }) {
  const {
    manualEmail,
    eventName,
    eventCode,
    organizerSession,
    participantEmail,
  } = fixture;
  const { rankedRail, calendarUid } = confirmation;

  // the confirmation reached, so the cancellation is reviewed and
  // confirmed first too. Until then the event stays finalized.
  await page.getByRole("button", { name: "Reactivate event" }).click();
  const reopenDialog = page.getByRole("dialog", {
    name: "Reopen scheduling",
  });
  const cancellationEnvelope = await reviewEmail(reopenDialog, {
    summary: [
      "2 people who received the confirmation will be told the meeting is canceled.",
    ],
    to: manualEmail,
    subject: `Scheduling reopened: ${eventName}`,
    attachments: `releviz-${eventCode}-final.ics`,
    heading: "Scheduling reopened",
    text: [
      `Scheduling for ${eventName} has reopened.`,
      "The previously confirmed calendar invitation has been canceled.",
    ],
  });
  const reopenAndSend = await continueToConfirm(
    reopenDialog,
    "Reopen and email 2 people?",
    "Reopen and send 2 emails",
  );
  await expect(reopenDialog).toContainText(
    "The confirmed meeting is canceled and responses open again.",
  );
  const beforeReopen = await apiJson(
    request,
    "GET",
    `/events?code=${eventCode}`,
    organizerSession.access,
  );
  expect(beforeReopen.payload.event.status).toBe("finalized");
  const cancellationStartedAt = Date.now() - 1000;
  const cancellationResponsePromise = page.waitForResponse(
    (response) =>
      response.request().method() === "PUT" &&
      response.url().includes(`/events/lifecycle?code=${eventCode}`),
  );
  await reopenAndSend.click();
  const cancellationResponse = await cancellationResponsePromise;
  expect(cancellationResponse.status()).toBe(202);
  await expect(reopenDialog).toHaveCount(0);
  // The suite's email worker dispatches queued jobs within half a second and
  // the progress widget re-reads the server after three, so the "queued"
  // state is too short-lived to assert in the UI on a slow browser (WebKit).
  // The response carries the count the workspace renders from.
  expect((await cancellationResponse.json()).cancellationEnqueued).toBe(2);
  await expect(
    page.getByText("This event is active and accepting responses."),
  ).toBeVisible();
  // Reactivating unlocks picking: the Finalize step asks for a window
  // again instead of still offering the meeting that was just cancelled.
  const finalizeStep = page.locator("#organizer-finalize");
  await expect(finalizeStep).toContainText("No time selected yet");
  await expect(finalizeStep).toContainText(
    "Pick a time on the calendar, or choose a recommended or other time above.",
  );
  // Only the pick area: an open Other times list names recommended ranks.
  await expect(finalizeStep.locator(".finalize-block__body")).not.toContainText(
    "Recommended #",
  );
  await expect(finalizeStep).not.toContainText("The meeting is finalized");
  await expect(finalizeStep).not.toContainText("This meeting is finalized");
  await expect(rankedRail).toHaveCount(1);
  await expect(
    page.getByRole("grid", { name: /^Meeting time calendar/ }),
  ).not.toHaveAttribute("aria-readonly");
  const cancellationDeliveryProgress = page.getByLabel(
    "Event delivery progress",
  );
  await expect(cancellationDeliveryProgress).toContainText(
    "Final cancellation delivery",
  );
  await expect(cancellationDeliveryProgress.getByText("2 total")).toBeVisible();
  dispatchEmailJobs();
  await expect(cancellationDeliveryProgress.getByText("2 sent")).toBeVisible({
    timeout: LIVE_SYNC_TIMEOUT_MS,
  });
  const cancellation = await latestEmailFor(
    participantEmail,
    cancellationStartedAt,
    (body) => body.includes("Scheduling for") && body.includes("METHOD:CANCEL"),
  );
  expect(cancellation).toContain(`UID:${calendarUid}`);
  expect(cancellation).toContain("SEQUENCE:1");
  const manualCancellation = await latestEmailFor(
    manualEmail,
    cancellationStartedAt,
    (body) => body.includes("Scheduling for") && body.includes("METHOD:CANCEL"),
  );
  expectDeliveredAsPreviewed(
    manualCancellation,
    cancellationEnvelope,
    manualEmail,
  );
}

module.exports = { cancelMeeting };
