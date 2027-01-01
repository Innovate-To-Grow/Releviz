const { expect } = require("@playwright/test");
const {
  selectedCells,
  unselectedCells,
  ownResponse,
  waitForAutosave,
} = require("./responses");
const { registerAccount, readSession } = require("../helpers/account");

async function paintConflicts({ browser, initial, request }) {
  const { runId, event, allAvailable } = initial;

  // A participant joins in the browser and lands on an all-Available grid
  // with the Busy brush ready.
  const painterContext = await browser.newContext();
  const painterPage = await painterContext.newPage();
  await registerAccount(
    painterPage,
    `start-painter-${runId}@example.com`,
    "Pia",
    "Painter",
  );
  const painterToken = (await readSession(painterPage)).access;
  await painterPage.goto(`/event?code=${event.code}`);
  await expect(
    painterPage.getByRole("heading", { name: "Join Event" }),
  ).toBeVisible();
  await expect(
    painterPage.getByText(
      "Join, mark the times that do not work for you, then submit your response.",
    ),
  ).toBeVisible();
  await painterPage
    .getByRole("button", { name: "Join as Pia Painter" })
    .click();
  await expect(painterPage.getByText(/Welcome, Pia Painter/)).toBeVisible();

  const grid = painterPage.getByRole("grid", { name: "Availability" });
  await expect(grid).toBeVisible();
  await expect(selectedCells(grid)).toHaveCount(event.slotCount);
  await expect(unselectedCells(grid)).toHaveCount(0);
  const brush = painterPage.getByRole("group", {
    name: "Availability status",
  });
  const busyBrush = brush.getByRole("button", { name: "Busy", exact: true });
  const availableBrush = brush.getByRole("button", {
    name: "Available",
    exact: true,
  });
  await expect(busyBrush).toHaveAttribute("aria-pressed", "true");
  await expect(availableBrush).toHaveAttribute("aria-pressed", "false");
  await expect(
    painterPage
      .getByText(
        "Every time starts as Available. Paint Busy over the times that do not work for you.",
      )
      .first(),
  ).toBeVisible();
  await expect(
    painterPage.getByRole("button", { name: "Apply Busy to all" }),
  ).toBeVisible();
  const markAllAvailable = painterPage.getByRole("button", {
    name: "Mark all Available",
  });
  await expect(markAllAvailable).toBeVisible();
  await expect(
    painterPage.getByRole("button", { name: "Mark all Busy" }),
  ).toHaveCount(0);
  const joinedPainter = await ownResponse(request, painterToken, event.code);
  expect(joinedPainter.availabilityInperson).toEqual(allAvailable);
  expect(joinedPainter.availabilityVirtual).toEqual(allAvailable);
  expect(joinedPainter.submitted).toBe(0);

  // Painting one cell with the pre-selected brush marks just that time
  // Busy; everything else stays Available.
  const firstCell = grid.locator('[data-cell-idx="0"]');
  const firstSave = waitForAutosave(painterPage);
  await firstCell.click();
  await firstSave;
  await expect(firstCell).toHaveAttribute("aria-selected", "false");
  await expect(selectedCells(grid)).toHaveCount(event.slotCount - 1);
  await expect(
    painterPage.getByText("Draft saved. Submit when you are ready."),
  ).toBeVisible();
  let painter = await ownResponse(request, painterToken, event.code);
  expect(painter.availabilityInperson[0]).toBe(0);
  expect(
    painter.availabilityInperson.slice(1).every((value) => value === 1),
  ).toBe(true);
  // An in-person event never touches the virtual channel.
  expect(painter.availabilityVirtual).toEqual(allAvailable);
  expect(painter.version).toBeGreaterThan(joinedPainter.version);

  // "Mark all Available" restores the starting state.
  const restore = waitForAutosave(painterPage);
  await markAllAvailable.click();
  await restore;
  await expect(selectedCells(grid)).toHaveCount(event.slotCount);
  painter = await ownResponse(request, painterToken, event.code);
  expect(painter.availabilityInperson).toEqual(allAvailable);

  // Paint again so this response differs from the default before the
  // organizer changes the setting: only untouched schedules follow it.
  const secondSave = waitForAutosave(painterPage);
  await firstCell.click();
  await secondSave;
  await expect(firstCell).toHaveAttribute("aria-selected", "false");
  const painterBeforeFlip = await ownResponse(
    request,
    painterToken,
    event.code,
  );
  expect(painterBeforeFlip.availabilityInperson[0]).toBe(0);

  return { painterToken, painterBeforeFlip, painterContext };
}

module.exports = { paintConflicts };
