const { expect } = require("@playwright/test");

// The revision the Time Table is current at, or -1 while it is still
// updating.
async function currentResultsRevision(page) {
  const revision = await page
    .locator('[data-results-status="fresh"]')
    .getAttribute("data-results-revision", { timeout: 500 })
    .catch(() => null);
  return revision === null ? -1 : Number(revision);
}

// The Finalize step reads a picked time's attendance on its own; its
// Finalize button stays disabled until that reading is current.
async function waitForAttendanceReview(page) {
  await expect(
    page.getByText("Attendance review is current for this candidate."),
  ).toBeVisible({ timeout: 20_000 });
}

module.exports = { currentResultsRevision, waitForAttendanceReview };
