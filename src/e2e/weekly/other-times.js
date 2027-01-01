const { expect } = require("@playwright/test");
const { expectAccessible } = require("../helpers/accessibility");
const { isUncovered } = require("../calendar/grid");

async function chooseAnotherTime({ page, workspace, selection }) {
  const { grid } = workspace;
  const { candidate } = selection;

  // Other times, inside Finalize, picks any open time with one click, like
  // the recommended times: a day, then a time chip. The last week offered
  // is weeks ahead of the one on screen, so the calendar has to move to
  // show the pick; focus stays on the chip.
  const otherTimes = page.locator("details#organizer-other-times");
  await otherTimes.locator("> summary").click();
  await expect(otherTimes).toHaveAttribute("open", "");
  // The summary just clicked is brought out from under the calendar as it
  // pins.
  await expect
    .poll(() => isUncovered(otherTimes.locator("> summary")))
    .toBe(true);
  const laterDays = otherTimes.getByRole("button", { name: "Later days" });
  await expect(laterDays).toBeVisible();
  // The arrows stay focusable at the ends and say so with aria-disabled.
  for (
    let step = 0;
    step < 8 && (await laterDays.getAttribute("aria-disabled")) !== "true";
    step += 1
  ) {
    await laterDays.click();
  }
  await expect(laterDays).toHaveAttribute("aria-disabled", "true");
  const dayChips = otherTimes
    .getByRole("group", { name: "Day", exact: true })
    .getByRole("button");
  const lastDayChip = dayChips.last();
  await lastDayChip.click();
  await expect(lastDayChip).toHaveAttribute("aria-pressed", "true");
  const lastDayName = (
    await lastDayChip.locator(".day-chip__date").textContent()
  ).trim();
  const timeChip = otherTimes.locator(".ranked-chips .ranked-chip").nth(1);
  const chipTimes = await timeChip.locator(".ranked-chip__title").textContent();
  // Choosing shows on the time table: the calendar stays in view (pinned
  // while a picker is open), moves to the day listed and highlights it,
  // and draws the time under the pointer.
  await expect(
    page.locator(".meeting-results--pinned > .meeting-calendar"),
  ).toHaveCSS("position", "sticky");
  await expect(
    grid.locator(".meeting-calendar__column-header--focus"),
  ).toContainText(lastDayName);
  await timeChip.hover();
  const candidateBlock = page.locator(".meeting-calendar__block--candidate");
  await expect(candidateBlock).toContainText(chipTimes);
  // Drawn where it can be seen: the pinned grid scrolls to it.
  await expect(candidateBlock).toBeInViewport();
  // Keyboard focus on a chip is never hidden under the pinned calendar.
  await timeChip.focus();
  await expect.poll(() => isUncovered(timeChip)).toBe(true);
  await expectAccessible(page, "organizer other times");
  await timeChip.click();
  await expect(candidate).toContainText(chipTimes);
  await expect(candidate).toContainText(lastDayName);
  await expect(timeChip).toHaveAttribute("aria-pressed", "true");
  await expect(timeChip).toBeFocused();
  await expect(
    grid.getByRole("columnheader", { name: lastDayName }),
  ).toBeVisible();
  await expect(grid.locator('[aria-selected="true"]')).toHaveCount(2);
}

module.exports = { chooseAnotherTime };
