const { expect } = require("@playwright/test");
const {
  fillTextbox,
  selectOption,
  openBlockedTimes,
} = require("../helpers/controls");

async function startUnblockedEvent({ page, fixture }) {
  const { runId } = fixture;

  // A brand-new event lands on its organizer page with the empty editor
  // already open, so blocks can be painted before anyone is invited.
  await page.goto("/dashboard");
  await page.getByRole("link", { name: "Create New Event" }).click();
  await fillTextbox(page, "Event Name", `Calendar fresh ${runId}`);
  await fillTextbox(page, "Location / Address", "Fresh Room");
  await selectOption(page, "Event timezone", "UTC");
  await page.getByRole("button", { name: "Create Event" }).click();
  await page.waitForURL(/\/event\?code=/);
  // A fresh event starts with the step closed; opening it paints on the
  // calendar itself (there is no second grid).
  const freshBlockedTimes = page.locator("details.organizer-blocked-times");
  await expect(freshBlockedTimes).toBeVisible();
  await expect(freshBlockedTimes).not.toHaveAttribute("open", "");
  await expect(freshBlockedTimes.locator("summary")).toContainText(
    "0 slots blocked",
  );
  await openBlockedTimes(page);
  await expect(
    page.getByRole("grid", { name: /marking blocked times$/ }),
  ).toBeVisible();
  await expect(page.locator("[data-blocked-paint]").first()).toBeVisible();
  await expect(
    page.getByRole("grid", { name: "Blocked times", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByText("This event is active and accepting responses."),
  ).toBeVisible();
}

module.exports = { startUnblockedEvent };
