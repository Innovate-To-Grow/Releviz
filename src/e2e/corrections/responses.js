const { expect } = require("@playwright/test");
const { dispatchEmailJobs } = require("../helpers/backend");
const {
  responseBadge,
  LIVE_SYNC_TIMEOUT_MS,
  participantRow,
  participantSummary,
} = require("../workspace/participants");

async function checkResponseFilters({ page, people }) {
  const { adaRow, ownRow } = people;
  // The Filter popover has one Response group, and choosing an option
  // leaves one Response chip. Ben's queued invitation counts as not sent
  // until it is delivered, so wait for it to land first.
  dispatchEmailJobs();
  const benRow = participantRow(page, "Ben Leaving");
  await expect(responseBadge(benRow)).toHaveText("Invited", {
    timeout: LIVE_SYNC_TIMEOUT_MS,
  });
  const filterButton = page
    .locator("#organizer-roster")
    .getByRole("button", { name: /^Filter/ });
  await filterButton.click();
  const responseGroup = page.getByRole("group", {
    name: "Response",
    exact: true,
  });
  await expect(responseGroup.locator("label")).toHaveText([
    "Any",
    "Submitted",
    "Not submitted",
    "Not invited yet",
    "Sending invite",
    "Invite failed",
    "Invited",
    "Started",
  ]);
  await expect(
    page.getByRole("group", { name: "Invitation", exact: true }),
  ).toHaveCount(0);
  // WebKit does not focus a button on pointer click. Send Escape through
  // the trigger so the popover receives the key in every browser.
  async function closeFilter() {
    await filterButton.press("Escape");
    await expect(filterButton).toHaveAttribute("aria-expanded", "false");
  }

  async function chooseResponseFilter(label) {
    await filterButton.click();
    await responseGroup
      .getByRole("radio", { name: label, exact: true })
      .click();
    await closeFilter();
  }

  await closeFilter();

  await chooseResponseFilter("Not invited yet");
  await expect(participantSummary(page)).toContainText("Showing 1 of 3 people");
  await expect(adaRow).toBeVisible();
  await expect(benRow).toHaveCount(0);
  await expect(ownRow).toHaveCount(0);
  await expect(
    page.getByRole("button", {
      name: "Remove filter Response: Not invited yet",
    }),
  ).toBeVisible();
  // The pair of API filters behind the option is one active filter.
  await expect(filterButton).toContainText("1 active");

  await chooseResponseFilter("Invited");
  await expect(participantSummary(page)).toContainText("Showing 1 of 3 people");
  await expect(benRow).toBeVisible();
  await expect(adaRow).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: /^Remove filter Response:/ }),
  ).toHaveCount(1);
  await expect(
    page.getByRole("button", { name: "Remove filter Response: Invited" }),
  ).toBeVisible();

  await chooseResponseFilter("Submitted");
  await expect(participantSummary(page)).toContainText("Showing 1 of 3 people");
  await expect(ownRow).toBeVisible();
  await expect(benRow).toHaveCount(0);

  // Not submitted is everyone who has not submitted, invited or not.
  await chooseResponseFilter("Not submitted");
  await expect(participantSummary(page)).toContainText("Showing 2 of 3 people");
  await expect(adaRow).toBeVisible();
  await expect(benRow).toBeVisible();
  await expect(ownRow).toHaveCount(0);

  // The chip clears both API filters behind the option at once.
  await page
    .getByRole("button", { name: "Remove filter Response: Not submitted" })
    .click();
  await expect(participantSummary(page)).toContainText("3 people");
  await expect(participantSummary(page)).not.toContainText("Showing");
  await expect(
    page.getByRole("button", { name: /^Remove filter Response:/ }),
  ).toHaveCount(0);
  await expect(ownRow).toBeVisible();
}

module.exports = { checkResponseFilters };
