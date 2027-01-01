const { expect } = require("@playwright/test");
const fs = require("node:fs/promises");
const { dispatchEmailJobs } = require("../../helpers/backend");
const { latestEmailFor } = require("../../helpers/email");
const { apiJson } = require("../../helpers/events");
const {
  expectDeliveredAsPreviewed,
  textLine,
} = require("../../workspace/email");
const { LIVE_SYNC_TIMEOUT_MS } = require("../../workspace/participants");

async function confirmAndDownload({ page, fixture, review, request }) {
  const { eventCode, organizerSession, participantEmail, manualEmail } =
    fixture;
  const { finalizeFirst, firstFinalizeDialog, firstConfirmation } = review;

  const firstFinalStartedAt = Date.now() - 1000;
  const firstFinalResponsePromise = page.waitForResponse(
    (response) =>
      response.request().method() === "PUT" &&
      response.url().includes(`/events/finalization?code=${eventCode}`),
  );
  await finalizeFirst.click();
  expect((await firstFinalResponsePromise).status()).toBe(202);
  await expect(firstFinalizeDialog).toHaveCount(0);
  await expect(
    page.getByText(
      "The meeting is finalized and calendar invitations are queued.",
    ),
  ).toBeVisible();
  // Invitation delivery joins the workspace banner with every other run.
  const finalizationDeliveryProgress = page.getByLabel(
    "Event delivery progress",
  );
  await expect(finalizationDeliveryProgress).toContainText(
    "Final confirmation delivery",
  );
  await expect(finalizationDeliveryProgress.getByText("2 total")).toBeVisible();
  dispatchEmailJobs();
  // The card keeps reading its run whatever the event's lifecycle state.
  await expect(finalizationDeliveryProgress.getByText("2 sent")).toBeVisible({
    timeout: LIVE_SYNC_TIMEOUT_MS,
  });
  const firstFinalEvent = await apiJson(
    request,
    "GET",
    `/events?code=${eventCode}`,
    organizerSession.access,
  );
  expect(firstFinalEvent.payload.event.status).toBe("finalized");
  expect(firstFinalEvent.payload.event.finalMeeting.calendarSequence).toBe(0);
  const calendarUid = firstFinalEvent.payload.event.finalMeeting.calendarUid;
  const participantFinal = await latestEmailFor(
    participantEmail,
    firstFinalStartedAt,
    (body) =>
      body.includes("The final meeting time") &&
      body.includes("METHOD:REQUEST"),
  );
  expect(participantFinal).toContain(`UID:${calendarUid}`);
  const manualFinal = await latestEmailFor(
    manualEmail,
    firstFinalStartedAt,
    (body) =>
      body.includes("The final meeting time") &&
      body.includes("METHOD:REQUEST"),
  );
  expect(manualFinal).toContain("X-WR-TIMEZONE:UTC");
  // The confirmation that went out is the one reviewed, for the same time.
  expectDeliveredAsPreviewed(manualFinal, firstConfirmation, manualEmail);
  const previewedWhen = textLine(firstConfirmation.text, "When: ");
  expect(previewedWhen).toBeTruthy();
  expect(manualFinal).toContain(previewedWhen);

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download calendar (.ics)" }).click();
  const calendarDownload = await downloadPromise;
  expect(calendarDownload.suggestedFilename()).toMatch(/\.ics$/);
  expect(await fs.readFile(await calendarDownload.path(), "utf8")).toContain(
    "METHOD:REQUEST",
  );

  // While the meeting is finalized, picking is locked until the event is
  // reactivated: Finalize offers no lists and the calendar is read-only.
  // (The pick that was finalized is kept, but no longer drawn.)
  const rankedRail = page.locator("details.organizer-recommended-times");
  await expect(rankedRail).toHaveCount(0);
  await expect(page.locator("details#organizer-other-times")).toHaveCount(0);
  await expect(
    page.getByRole("grid", { name: /^Meeting time calendar/ }),
  ).toHaveAttribute("aria-readonly", "true");

  // Reopening a finalized event cancels its meeting and emails everyone

  return {
    rankedRail,
    calendarUid,
    previewedWhen,
    finalizationDeliveryProgress,
  };
}

module.exports = { confirmAndDownload };
