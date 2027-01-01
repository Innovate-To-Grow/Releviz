const { expect } = require("@playwright/test");
const { recomputeEventResults } = require("../../helpers/backend");
const { openRecommendedTimes } = require("../../helpers/controls");
const { apiJson } = require("../../helpers/events");
const { reviewEmail, continueToConfirm } = require("../../workspace/email");
const { waitForAttendanceReview } = require("../../workspace/results");

async function reviewFirstFinalization({ fixture, page, request }) {
  const { eventCode, eventName, manualEmail, organizerSession } = fixture;

  recomputeEventResults(eventCode);
  await page.goto(`/event?code=${eventCode}`);
  await expect(
    page.getByRole("heading", { level: 2, name: eventName }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Time Table" })).toBeVisible();
  await expect(
    page.getByText("Group availability for a 60-minute meeting."),
  ).toBeVisible();
  await expect(page.locator('[data-results-status="fresh"]')).toBeVisible();
  await openRecommendedTimes(page);
  await page.getByRole("button", { name: "Choose this time" }).first().click();
  // The recommended times sit inside Finalize: the chosen chip keeps focus
  // and the step below it shows the pick.
  await expect(
    page.locator("details.organizer-recommended-times .ranked-chip").first(),
  ).toBeFocused();
  await expect(page.locator(".final-candidate")).toContainText(
    "Recommended #1",
  );
  await waitForAttendanceReview(page);
  await expect(page.getByText("Available", { exact: true })).toBeVisible();
  // The count tiles are backed by a per-person breakdown: a header row plus
  // one row for each roster entry.
  const attendanceTable = page
    .locator("#organizer-finalize")
    .getByRole("table", { name: "Attendance by person" });
  await expect(attendanceTable).toBeVisible();
  await expect(
    attendanceTable.getByRole("columnheader", { name: "Person" }),
  ).toBeVisible();
  expect(await attendanceTable.getByRole("row").count()).toBeGreaterThanOrEqual(
    2,
  );

  // Finalizing emails everyone who was invited, so the confirmation is
  // reviewed first (for the time being finalized, with its calendar
  // invitation attached) and then confirmed a second time. Until then the
  // event stays active.
  await page
    .locator("#organizer-finalize")
    .getByRole("button", { name: "Finalize meeting" })
    .click();
  const firstFinalizeDialog = page.getByRole("dialog", {
    name: "Finalize meeting",
  });
  const firstConfirmation = await reviewEmail(firstFinalizeDialog, {
    summary: [
      "2 invited people will receive the confirmation and a calendar invitation.",
    ],
    to: manualEmail,
    subject: `Confirmed: ${eventName}`,
    attachments: `releviz-${eventCode}-final.ics`,
    heading: "Meeting confirmed",
    text: [
      `The final meeting time for ${eventName} is confirmed.`,
      "Timezone: UTC",
      "A calendar invitation is attached.",
    ],
  });
  const finalizeFirst = await continueToConfirm(
    firstFinalizeDialog,
    "Finalize and email 2 people?",
    "Finalize and send 2 emails",
  );
  const beforeFirstFinal = await apiJson(
    request,
    "GET",
    `/events?code=${eventCode}`,
    organizerSession.access,
  );
  expect(beforeFirstFinal.payload.event.status).toBe("active");

  return { finalizeFirst, firstFinalizeDialog, firstConfirmation };
}

module.exports = { reviewFirstFinalization };
