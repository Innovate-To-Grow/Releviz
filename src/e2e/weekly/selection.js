const { expect } = require("@playwright/test");
const { expectAccessible } = require("../helpers/accessibility");
const {
  gotoWeekWith,
  cellAt,
  pickCell,
  shortDate,
  isoDate,
} = require("../calendar/grid");
const { openRecommendedTimes } = require("../helpers/controls");
const { DAY_MS } = require("../helpers/environment");

async function pickByPointerAndKeyboard({ page, workspace, weeks, fixture }) {
  const { grid, rail } = workspace;
  const { customWednesday, finalizeStep, customWeek, customMonday } = weeks;
  const { best } = fixture;

  // Pointer pick: Wednesday 14:00 starts a 60-minute custom window.
  await gotoWeekWith(page, grid, customWednesday);
  const wednesday14 = cellAt(grid, 10, 2);
  await expect(wednesday14).toHaveAttribute("data-state", "startable");
  await pickCell(page, wednesday14, "Wed 14:00–15:00");
  // A calendar pick opens the collapsed Finalize step and focuses it.
  await expect(finalizeStep).toHaveAttribute("open", "");
  await expect(page.getByRole("heading", { name: "Finalize" })).toBeFocused();
  await expect(
    page.getByText("Attendance review is current for this candidate."),
  ).toBeVisible();
  await expectAccessible(page, "organizer finalize step");
  const candidate = page.locator(".final-candidate");
  await expect(candidate).toContainText("Wed 14:00–15:00");
  await expect(candidate).toContainText("Custom window");
  await expect(candidate).toContainText(
    "Up to 57% weighted · 50% unweighted across this window (its lowest slot; people must be free for all of it).",
  );
  await expect(wednesday14).toHaveAttribute("aria-selected", "true");
  await expect(cellAt(grid, 11, 2)).toHaveAttribute("aria-selected", "true");
  await expect(cellAt(grid, 12, 2)).not.toHaveAttribute(
    "aria-selected",
    "true",
  );
  await expect(
    page.locator(".meeting-calendar__block--selected"),
  ).toBeVisible();

  // Keyboard pick: two rows down, Enter selects 15:00–16:00. The last row
  // cannot start a 60-minute window and stays inert.
  await wednesday14.focus();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await expect(cellAt(grid, 12, 2)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(candidate).toContainText("Wed 15:00–16:00");
  // A pick hands focus to the Finalize heading; come back to the grid.
  await cellAt(grid, 12, 2).focus();
  await page.keyboard.press("End");
  await expect(cellAt(grid, 12, 4)).toBeFocused();
  await page.keyboard.press("Home");
  await expect(cellAt(grid, 12, 0)).toBeFocused();
  const lastRow = cellAt(grid, 15, 2);
  await expect(lastRow).toHaveAttribute("data-state", "tail");
  await expect(lastRow).toHaveAttribute("aria-disabled", "true");
  await lastRow.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press(" ");
  await expect(candidate).toContainText("Wed 15:00–16:00");
  await cellAt(grid, 12, 0).focus();
  await page.keyboard.press("PageDown");
  await expect(
    grid.getByRole("columnheader", {
      name: shortDate(isoDate(customWeek + 8 * DAY_MS)),
    }),
  ).toBeVisible();
  await page.keyboard.press("PageUp");
  await expect(
    grid.getByRole("columnheader", { name: shortDate(customMonday) }),
  ).toBeVisible();

  // Choosing a recommended time reveals it on the calendar and keeps focus
  // on its chip (the list lives inside Finalize, next to the result), and
  // clicking the first cell of a recommended time yields that exact result.
  await openRecommendedTimes(page);
  const secondChoice = rail
    .getByRole("button", { name: "Choose this time" })
    .nth(1);
  await secondChoice.click();
  await expect(rail.getByRole("button", { name: "Selected time" })).toHaveCount(
    1,
  );
  await expect(rail.locator(".ranked-chip").nth(1)).toBeFocused();
  await expect(candidate).toContainText("Recommended #2");
  await expect(candidate).toContainText("Tue 11:00–12:00");
  await expect(candidate).toContainText(
    "86% weighted · 75% unweighted · 3 fully available",
  );
  await expect(grid.locator('[aria-selected="true"]')).toHaveCount(2);
  const bestDate = best.suggestedStartsAt.slice(0, 10);
  await gotoWeekWith(page, grid, bestDate);
  const bestCell = cellAt(grid, 2, 0);
  await expect(bestCell).toHaveAttribute(
    "aria-label",
    /Inside recommended time #1/,
  );
  await pickCell(page, bestCell, "Recommended #1");
  await expect(candidate).toContainText("Mon 10:00–11:00");
  await expect(candidate).toContainText(
    "100% weighted · 100% unweighted · 4 fully available",
  );
  await expect(rail.locator(".ranked-chip").first()).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  return { candidate };
}

module.exports = { pickByPointerAndKeyboard };
