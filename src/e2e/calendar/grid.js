const { expect } = require("@playwright/test");
const { DAY_MS } = require("../helpers/environment");

const ROW_HEADER = 1; // every calendar row starts with its time label

function isoDate(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

// Sunday-based weeks, matching the API's weekday numbering (Sun = 0).
function weekStartMs(now = Date.now()) {
  const day = new Date(now);
  day.setUTCHours(0, 0, 0, 0);
  return day.getTime() - day.getUTCDay() * DAY_MS;
}

function shortDate(date) {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

function cellAt(grid, row, column) {
  return grid
    .getByRole("row")
    .nth(row + ROW_HEADER)
    .getByRole("gridcell")
    .nth(column);
}

async function gotoWeekWith(page, grid, date) {
  const dayHeader = grid.getByRole("columnheader", {
    name: shortDate(date),
  });
  if (await dayHeader.count()) return;
  // Only "Next week" walks forward, so start from the current week when the
  // target may be behind the week on screen.
  const thisWeek = page.getByRole("button", { name: "This week" });
  if (await thisWeek.isEnabled()) await thisWeek.click();
  for (let attempt = 0; attempt < 8; attempt += 1) {
    if (await dayHeader.count()) return;
    await page.getByRole("button", { name: "Next week" }).click();
  }
  throw new Error(`The calendar never reached the week of ${date}.`);
}

// Clicks a calendar cell until the Finalize candidate reflects the pick. A
// pick made right after the grid re-renders (a rail choice reveals its week,
// a week change swaps every cell) can be dropped by slower engines, so the
// click is retried instead of asserted once; selecting is idempotent.
async function pickCell(page, cell, expectedText) {
  const candidate = page.locator(".final-candidate");
  await expect
    .poll(
      async () => {
        await cell.click();
        return candidate.textContent();
      },
      { timeout: 20_000, intervals: [500, 1000, 2000] },
    )
    .toContain(expectedText);
}

// Whether `locator` is the topmost element at its own centre, i.e. not
// hidden under something pinned over it (the calendar while picking).
async function isUncovered(locator) {
  return locator.evaluate((element) => {
    const box = element.getBoundingClientRect();
    const hit = document.elementFromPoint(
      box.left + box.width / 2,
      box.top + Math.min(box.height / 2, 12),
    );
    return element.contains(hit);
  });
}

module.exports = {
  cellAt,
  gotoWeekWith,
  isUncovered,
  isoDate,
  pickCell,
  shortDate,
  weekStartMs,
};
