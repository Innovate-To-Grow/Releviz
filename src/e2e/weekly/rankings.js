const { expect } = require("@playwright/test");
const { expectAccessible } = require("../helpers/accessibility");
const { openRecommendedTimes } = require("../helpers/controls");

async function openRankedTimes({ page, fixture }) {
  const { event } = fixture;

  await page.goto(`/event?code=${event.code}`);
  await expect(
    page.getByRole("heading", { level: 2, name: event.name }),
  ).toBeVisible();
  await expect(page.locator('[data-results-status="fresh"]')).toBeVisible();
  const grid = page.getByRole("grid", { name: /^Meeting time calendar, / });
  await expect(grid).toBeVisible();
  await expect(grid.getByRole("columnheader")).toHaveCount(6);
  await expect(grid.getByRole("columnheader").nth(1)).toContainText("Mon");
  await expect(grid.getByRole("columnheader").nth(5)).toContainText("Fri");
  const rail = page.locator("details.organizer-recommended-times");
  // The recommended times sit collapsed inside the (collapsed) Finalize
  // step with a one-line summary of the best one, which Finalize's own
  // summary counts; the calendar outlines none until the list is opened.
  await expect(rail).not.toHaveAttribute("open", "");
  await expect(page.locator("#organizer-finalize")).not.toHaveAttribute(
    "open",
    "",
  );
  await expect(page.locator("#organizer-finalize > summary")).toContainText(
    "No time selected yet · 3 recommended",
  );
  await expect(rail).toContainText(/\d+ recommended · best /);
  await expect(
    rail.getByRole("button", { name: "Choose this time" }).first(),
  ).toBeHidden();
  await expect(page.locator(".meeting-calendar__block--rank")).toHaveCount(0);
  await expect(
    page.getByText("Recommended time", { exact: true }),
  ).toBeHidden();
  await openRecommendedTimes(page);
  await expect(
    rail.getByRole("button", { name: "Choose this time" }).first(),
  ).toBeVisible();
  await expect(
    page.getByText("Recommended time", { exact: true }),
  ).toBeVisible();
  // Only windows someone can attend in full, at least half as good as the
  // best: Thursday 09:00 (Ada and Dev, 43% weighted) is under half of
  // Monday's 100%, and the 0% windows that used to pad the list to ten
  // (overlapping Monday's and each other) are gone.
  await expect(rail.locator(".ranked-chip__title")).toHaveText([
    "Mon 10:00–11:00",
    "Tue 11:00–12:00",
    "Wed 14:00–15:00",
  ]);
  await expect(rail.locator(".ranked-chip__share")).toHaveText([
    /^100% weighted/,
    /^86% weighted/,
    /^57% weighted/,
  ]);
  await expect(rail.locator(".ranked-chips__intro")).toContainText(
    "The next option drops to 43% weighted, under half of the best. Other times below lists every open time.",
  );
  await expect(rail.locator("summary")).toContainText(
    "3 recommended · best Mon 10:00–11:00",
  );
  await expect(rail.locator(".ranked-chip__rank").first()).toHaveText("#1");
  await expect(rail.locator(".ranked-chip--best")).toHaveCount(1);
  await expectAccessible(page, "organizer results calendar");

  return { grid, rail };
}

module.exports = { openRankedTimes };
