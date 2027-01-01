const { expect } = require("@playwright/test");
const { expectAccessible } = require("../helpers/accessibility");
const { finalizeCurrentSelection } = require("../calendar/finalize");
const {
  gotoWeekWith,
  pickCell,
  cellAt,
  shortDate,
} = require("../calendar/grid");
const { apiJson } = require("../helpers/events");

async function finalizeCustomTime({
  page,
  workspace,
  weeks,
  fixture,
  request,
}) {
  const { grid } = workspace;
  const { customWednesday } = weeks;
  const { event, token } = fixture;

  // Finalize a custom window and confirm the API stored the cell's instant.
  await gotoWeekWith(page, grid, customWednesday);
  await pickCell(page, cellAt(grid, 10, 2), "Custom window");
  await finalizeCurrentSelection(page, event.code);
  const finalized = await apiJson(
    request,
    "GET",
    `/events?code=${event.code}`,
    token,
  );
  expect(finalized.payload.event.status).toBe("finalized");
  expect(finalized.payload.event.finalMeeting).toEqual(
    expect.objectContaining({
      startsAt: `${customWednesday}T14:00:00+00:00`,
      endsAt: `${customWednesday}T15:00:00+00:00`,
      channel: "inperson",
    }),
  );
  // The finalizing button left with the review: focus is on Download.
  await expect(
    page.getByRole("button", { name: "Download calendar (.ics)" }),
  ).toBeFocused();
  await expect(page.locator(".meeting-calendar")).toHaveClass(
    /meeting-calendar--finalized/,
  );
  await expect(
    page.locator(".meeting-calendar__block--confirmed"),
  ).toBeVisible();
  // Picking is locked until the event is reactivated: Finalize offers no
  // lists, the grid is read-only, and the pick is not drawn over the
  // confirmed meeting, whose label stays readable.
  await expect(page.locator("#organizer-recommended-times")).toHaveCount(0);
  await expect(page.locator("#organizer-other-times")).toHaveCount(0);
  await expect(grid).toHaveAttribute("aria-readonly", "true");
  await expect(page.locator(".meeting-calendar__block--selected")).toHaveCount(
    0,
  );
  // (Overlays let the pointer through, so this compares label boxes.)
  const confirmedLabel = page.locator(
    ".meeting-calendar__block--confirmed .meeting-calendar__block-label",
  );
  await expect(confirmedLabel).toBeVisible();
  const labelsOverlap = await confirmedLabel.evaluate((label) => {
    const box = label.getBoundingClientRect();
    return [...document.querySelectorAll(".meeting-calendar__block-label")]
      .filter((other) => other !== label)
      .some((other) => {
        const rect = other.getBoundingClientRect();
        return (
          rect.left < box.right &&
          rect.right > box.left &&
          rect.top < box.bottom &&
          rect.bottom > box.top
        );
      });
  });
  expect(labelsOverlap).toBe(false);
  // A pick would re-key Finalize and drop the review below the meeting.
  // (The cell is aria-disabled, so the click is forced past Playwright's
  // enabled check: a real pointer still reaches it.)
  const lockedCell = cellAt(grid, 12, 2);
  await expect(lockedCell).toHaveAttribute("aria-disabled", "true");
  await lockedCell.click({ force: true });
  await expect(lockedCell).toBeFocused();
  await expect(grid.locator('[aria-selected="true"]')).toHaveCount(0);
  await expect(page.locator("#organizer-finalize > summary")).toContainText(
    "Finalized",
  );
  await expect(
    page.getByRole("group", { name: "Attendance review" }),
  ).toBeVisible();
  // Nobody on this event was invited by email, so the confirmation went
  // to nobody (see finalizeCurrentSelection).
  await expect(
    page.getByText("The meeting is finalized. Nobody was emailed."),
  ).toBeVisible();
  await expect(
    grid.getByRole("columnheader", { name: shortDate(customWednesday) }),
  ).toBeVisible();
  await expect(cellAt(grid, 10, 2)).toHaveAttribute(
    "aria-label",
    /Inside the confirmed meeting/,
  );
}

async function checkPhoneViewport({ browser, page, fixture }) {
  const { event } = fixture;

  // A phone-sized viewport scrolls the calendar, not the page.
  const mobileContext = await browser.newContext({
    viewport: { width: 375, height: 740 },
    hasTouch: true,
    storageState: await page.context().storageState(),
  });
  const mobilePage = await mobileContext.newPage();
  await mobilePage.goto(`/event?code=${event.code}`);
  const mobileGrid = mobilePage.getByRole("grid", {
    name: /^Meeting time calendar, /,
  });
  await expect(mobileGrid).toBeVisible();
  const overflow = await mobilePage.evaluate(() => ({
    page:
      document.documentElement.scrollWidth >
      document.documentElement.clientWidth,
    calendar: (() => {
      const scroller = document.querySelector(".meeting-calendar__scroll");
      return scroller ? scroller.scrollWidth > scroller.clientWidth : null;
    })(),
  }));
  expect(overflow.page).toBe(false);
  expect(overflow.calendar).toBe(true);
  // The Confirmed label (a check mark here) stays inside its block.
  const labelInside = await mobilePage
    .locator(".meeting-calendar__block--confirmed")
    .evaluate((block) => {
      const outer = block.getBoundingClientRect();
      const inner = block
        .querySelector(".meeting-calendar__block-label")
        .getBoundingClientRect();
      return inner.left >= outer.left && inner.right <= outer.right;
    });
  expect(labelInside).toBe(true);
  await expectAccessible(mobilePage, "organizer results calendar at 375px");
  await mobileContext.close();
}

module.exports = { checkPhoneViewport, finalizeCustomTime };
