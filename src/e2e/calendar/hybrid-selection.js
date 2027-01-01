const { expect } = require("@playwright/test");
const { finalizeCurrentSelection } = require("./finalize");
const { cellAt, pickCell } = require("./grid");
const { openRecommendedTimes } = require("../helpers/controls");
const { apiJson } = require("../helpers/events");

async function selectVirtualWindow({ page, fixture, request }) {
  const { event, dates, token } = fixture;

  await page.goto(`/event?code=${event.code}`);
  await expect(page.locator('[data-results-status="fresh"]')).toBeVisible();
  const grid = page.getByRole("grid", { name: /^Meeting time calendar, / });
  await expect(grid).toBeVisible();
  await expect(
    page.getByText("Dates 1–7 of 9", { exact: false }),
  ).toBeVisible();
  await expect(grid.getByRole("columnheader")).toHaveCount(8);
  const rail = page.locator("details.organizer-recommended-times");
  await openRecommendedTimes(page);
  const channelGroup = page.getByRole("group", { name: "Meeting channel" });
  const inPerson = channelGroup.getByRole("button", { name: "In person" });
  const virtual = channelGroup.getByRole("button", { name: "Virtual" });
  await expect(inPerson).toHaveAttribute("aria-pressed", "true");
  await expect(rail.locator(".ranked-chip__title").first()).toHaveText(
    `${dates[0]} 09:00–10:00`,
  );
  await expect(cellAt(grid, 0, 0)).toHaveAttribute(
    "aria-label",
    /Free in this slot: weighted 100%, unweighted 100% of 3 responses/,
  );

  await virtual.click();
  await expect(virtual).toHaveAttribute("aria-pressed", "true");
  // The rail keeps every ranked window; the calendar re-shades for the
  // chosen channel.
  const virtualBest = rail
    .locator(".ranked-chip")
    .filter({ hasText: `${dates[8]} 10:00–11:00` });
  await expect(virtualBest).toContainText("Virtual");
  await expect(virtualBest).toContainText("#2");
  // Until the organizer pages by hand, the calendar opens on the page that
  // holds the channel's best window.
  await expect(
    page.getByText("Dates 8–9 of 9", { exact: false }),
  ).toBeVisible();
  await expect(grid.getByRole("columnheader")).toHaveCount(3);
  // Kim's virtual hour (33%) is under half of the best time (100% in
  // person), so it is shaded but not ranked.
  await expect(cellAt(grid, 0, 0)).toHaveAttribute(
    "aria-label",
    /Free in this slot: weighted 33%, unweighted 33% of 3 responses/,
  );
  await expect(cellAt(grid, 0, 0)).not.toHaveAttribute(
    "aria-label",
    /Inside recommended time/,
  );
  await expect(rail.locator(".ranked-chip")).toHaveCount(2);
  await page.getByRole("button", { name: "Previous dates" }).click();
  await expect(
    page.getByText("Dates 1–7 of 9", { exact: false }),
  ).toBeVisible();
  await expect(cellAt(grid, 0, 0)).toHaveAttribute(
    "aria-label",
    /Free in this slot: weighted 0%, unweighted 0% of 3 responses/,
  );
  await expect(
    page.getByRole("button", { name: "Previous dates" }),
  ).toBeDisabled();
  await page.getByRole("button", { name: "Next dates" }).click();
  await expect(
    page.getByText("Dates 8–9 of 9", { exact: false }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Next dates" })).toBeDisabled();
  const lastDay10 = cellAt(grid, 2, 1);
  await expect(lastDay10).toHaveAttribute(
    "aria-label",
    /Free in this slot: weighted 67%, unweighted 67% of 3 responses.*Inside recommended time #2/,
  );
  await lastDay10.click();
  const candidate = page.locator(".final-candidate");
  await expect(candidate).toContainText("Recommended #2");
  await expect(candidate).toContainText("Virtual");
  await expect(rail.getByRole("button", { name: "Selected time" })).toHaveCount(
    1,
  );

  // A custom virtual window on the second page keeps the slot's own
  // instants, so finalization stores exactly what the API defined.
  const customCell = cellAt(grid, 3, 0);
  await expect(customCell).toHaveAttribute("data-state", "startable");
  await pickCell(page, customCell, "Custom window");
  await expect(customCell).toHaveAttribute("aria-selected", "true");
  await expect(candidate).toContainText("Custom window");
  const expectedSlot = event.slotGroups[7].slots[3];
  const expectedEnd = event.slotGroups[7].slots[4];
  await finalizeCurrentSelection(page, event.code);
  const finalized = await apiJson(
    request,
    "GET",
    `/events?code=${event.code}`,
    token,
  );
  expect(finalized.payload.event.finalMeeting).toEqual(
    expect.objectContaining({
      startsAt: expectedSlot.startsAt,
      endsAt: expectedEnd.endsAt,
      channel: "virtual",
    }),
  );
  await expect(
    page.getByRole("button", { name: "Previous dates" }),
  ).toBeEnabled();
  await expect(
    page.locator(".meeting-calendar__block--confirmed"),
  ).toBeVisible();
}

module.exports = { selectVirtualWindow };
