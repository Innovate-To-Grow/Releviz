const { expect } = require("@playwright/test");
const {
  gotoWeekWith,
  isoDate,
  weekStartMs,
  cellAt,
} = require("../calendar/grid");
const {
  openRecommendedTimes,
  closeBlockedTimes,
} = require("../helpers/controls");
const { DAY_MS } = require("../helpers/environment");

async function checkBlockedWindows({ page, fixture }) {
  const { event } = fixture;

  await page.goto(`/event?code=${event.code}`);
  await expect(page.locator('[data-results-status="fresh"]')).toBeVisible();
  // The editor only opens itself on an event without blocks.
  const blockedTimes = page.locator("details.organizer-blocked-times");
  await expect(blockedTimes).not.toHaveAttribute("open", "");
  await expect(blockedTimes.locator("summary")).toContainText(
    "2 slots blocked",
  );

  // Blocked cells are neutral: no share, no percentage, never startable.
  // The open cell just before a block cannot start a 60-minute window
  // either, but it keeps its own share. Blocks apply to every week.
  const grid = page.getByRole("grid", { name: /^Meeting time calendar, / });
  await expect(grid).toBeVisible();
  await gotoWeekWith(page, grid, isoDate(weekStartMs() + 8 * DAY_MS));
  const monday10 = cellAt(grid, 2, 0);
  await expect(monday10).toHaveAttribute("data-state", "blocked");
  await expect(monday10).toHaveAttribute("aria-disabled", "true");
  await expect(monday10).toHaveAttribute("data-blocked-slot", "true");
  await expect(monday10.locator(".meeting-calendar__cell-value")).toHaveText(
    "",
  );
  await expect(monday10).toHaveAttribute(
    "aria-label",
    /This time is blocked for the event/,
  );
  await expect(monday10).not.toHaveAttribute("aria-label", /Weighted/);
  const monday930 = cellAt(grid, 1, 0);
  await expect(monday930).toHaveAttribute("data-state", "blocked");
  await expect(monday930).toHaveAttribute("aria-disabled", "true");
  await expect(monday930).not.toHaveAttribute("data-blocked-slot");
  await expect(monday930).toHaveAttribute(
    "aria-label",
    /Free in this slot: weighted 0%, unweighted 0% of 3 responses.*would overlap a blocked time/,
  );
  await expect(cellAt(grid, 0, 0)).toHaveAttribute("data-state", "startable");

  // Ranked windows skip the blocked slots: the best window is Tuesday even
  // though everyone was free on Monday, and no rank badge covers a block.
  // Every other window scores 0 (nobody can attend all of it), so Tuesday
  // is the only one listed. The calendar shows it once the list is open.
  await openRecommendedTimes(page);
  const tuesday11 = cellAt(grid, 4, 1);
  await expect(tuesday11).toHaveAttribute("data-state", "startable");
  await expect(tuesday11).toHaveAttribute(
    "aria-label",
    /Free in this slot: weighted 67%, unweighted 67% of 3 responses.*Inside recommended time #1/,
  );
  await expect(monday10).not.toHaveAttribute(
    "aria-label",
    /Inside recommended time/,
  );
  await expect(
    grid.locator(
      '[data-blocked-slot="true"][aria-label*="Inside recommended time"]',
    ),
  ).toHaveCount(0);
  await expect(cellAt(grid, 0, 0)).not.toHaveAttribute(
    "aria-label",
    /Inside recommended time/,
  );
  await expect(monday930).not.toHaveAttribute(
    "aria-label",
    /Inside recommended time/,
  );
  const rail = page.locator("details.organizer-recommended-times");
  await expect(rail.locator(".ranked-chip__title")).toHaveText([
    "Tue 11:00–12:00",
  ]);

  return { grid, blockedTimes };
}

async function checkSavedBlocks({ page, workspace }) {
  const { grid } = workspace;

  // Closing the step hands the calendar back to the picker: the new block
  // is greyed out and the ranked outlines return (the list is still open).
  await closeBlockedTimes(page);
  await expect(grid).not.toHaveAccessibleName(/marking blocked times/);
  const tuesday9 = cellAt(grid, 0, 1);
  await expect(tuesday9).toHaveAttribute("data-state", "blocked");
  await expect(tuesday9).toHaveAttribute("data-blocked-slot", "true");
  await expect(tuesday9).toHaveAttribute("aria-disabled", "true");
  await expect(
    page.locator(".meeting-calendar__block--rank").first(),
  ).toBeVisible();

  // A participant's grid (here the managed drawer) shows all three blocks
  // greyed out and unpaintable, with the legend explaining the stripes.
  await page
    .locator("#organizer-roster")
    .getByRole("button", { name: "Edit schedule" })
    .first()
    .click();
  const drawer = page.getByRole("dialog");
  await expect(drawer).toBeVisible();
  await expect(drawer.locator('[data-blocked="true"]')).toHaveCount(3);
  await expect(
    drawer.locator('[data-blocked="true"][aria-disabled="true"]'),
  ).toHaveCount(3);
  await expect(
    drawer.locator('[data-blocked="true"][data-availability]'),
  ).toHaveCount(0);
  await expect(
    drawer.getByRole("list", { name: "Availability legend" }),
  ).toContainText("Blocked");
  await drawer.getByRole("button", { name: "Close schedule editor" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

module.exports = { checkBlockedWindows, checkSavedBlocks };
