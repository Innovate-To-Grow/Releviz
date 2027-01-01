const { expect } = require("@playwright/test");
const { weekStartMs, isoDate, shortDate, cellAt } = require("../calendar/grid");
const { DAY_MS } = require("../helpers/environment");

async function checkWeightedShares({ page, fixture, workspace }) {
  const { results } = fixture;
  const { grid, rail } = workspace;

  // Shading: the same cell reports both figures; the toggle changes the
  // value drawn in the cell.
  await page.getByRole("button", { name: "This week" }).click();
  await page.getByRole("button", { name: "Next week" }).click();
  const thisWeek = weekStartMs();
  const nextWeek = thisWeek + 7 * DAY_MS;
  const nextMonday = isoDate(nextWeek + 1 * DAY_MS);
  const nextWednesday = isoDate(nextWeek + 3 * DAY_MS);
  // Clicking a ranked window's suggested occurrence yields that ranked
  // pick, so the custom Wednesday pick below must not be the one the
  // ranking suggests; that depends on the weekday the suite runs on.
  const wednesdayRecommendation = results.payload.results.recommendations.find(
    (entry) => entry.label === "Wed 14:00–15:00",
  );
  const customWeek =
    wednesdayRecommendation?.suggestedStartsAt?.slice(0, 10) === nextWednesday
      ? nextWeek + 7 * DAY_MS
      : nextWeek;
  const customMonday = isoDate(customWeek + 1 * DAY_MS);
  const customWednesday = isoDate(customWeek + 3 * DAY_MS);
  await expect(
    grid.getByRole("columnheader", { name: shortDate(nextMonday) }),
  ).toBeVisible();
  const monday10 = cellAt(grid, 2, 0);
  await expect(monday10).toHaveAttribute(
    "aria-label",
    /Free in this slot: weighted 100%, unweighted 100% of 4 responses/,
  );
  await expect(monday10).toHaveAttribute(
    "aria-label",
    /Inside recommended time #1/,
  );
  const thursday9 = cellAt(grid, 0, 3);
  await expect(thursday9).toHaveAttribute(
    "aria-label",
    /Free in this slot: weighted 43%, unweighted 50% of 4 responses/,
  );
  await expect(thursday9.locator(".meeting-calendar__cell-value")).toHaveText(
    "43%",
  );
  const weightedButton = page.getByRole("button", {
    name: "Weighted",
    exact: true,
  });
  // Exact: the ranked chips name their unweighted share too.
  const unweightedButton = page.getByRole("button", {
    name: "Unweighted",
    exact: true,
  });
  await expect(weightedButton).toHaveAttribute("aria-pressed", "true");
  await unweightedButton.click();
  await expect(unweightedButton).toHaveAttribute("aria-pressed", "true");
  await expect(weightedButton).toHaveAttribute("aria-pressed", "false");
  await expect(thursday9.locator(".meeting-calendar__cell-value")).toHaveText(
    "50%",
  );
  await expect(
    page.getByText("0% → 100% of responses free in a slot (unweighted)"),
  ).toBeVisible();
  await weightedButton.click();
  await expect(thursday9.locator(".meeting-calendar__cell-value")).toHaveText(
    "43%",
  );

  // Ranked windows repeat every week and stay drawn wherever they can
  // still be picked.
  const rankBadges = page.locator(
    ".meeting-calendar__block--rank .meeting-calendar__rank",
  );
  await expect(rankBadges.first()).toHaveText("#1");
  await page.getByRole("button", { name: "Next week" }).click();
  await expect(
    grid.getByRole("columnheader", {
      name: shortDate(isoDate(nextWeek + 8 * DAY_MS)),
    }),
  ).toBeVisible();
  await expect(rankBadges.first()).toHaveText("#1");
  await page.getByRole("button", { name: "Previous week" }).click();
  await expect(
    grid.getByRole("columnheader", { name: shortDate(nextMonday) }),
  ).toBeVisible();

  // Closing Finalize closes the recommended times inside it, and their
  // outlines leave the calendar.
  const finalizeStep = page.locator("#organizer-finalize");
  await finalizeStep.locator("> summary").click();
  await expect(finalizeStep).not.toHaveAttribute("open", "");
  await expect(rail).not.toHaveAttribute("open", "");
  await expect(page.locator(".meeting-calendar__block--rank")).toHaveCount(0);

  return { customWednesday, finalizeStep, customWeek, customMonday };
}

module.exports = { checkWeightedShares };
