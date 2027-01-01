const { expect } = require("@playwright/test");
const { unselectedCells, selectedCells } = require("./responses");
const { registerAccount, readSession } = require("../helpers/account");
const { apiJson } = require("../helpers/events");

async function joinWithoutEditing({ browser, initial, request }) {
  const { runId, event, allAvailable } = initial;

  // A third person joins through the API and never opens the editor, so
  // their schedule is still exactly the seeded default.
  const untouchedContext = await browser.newContext();
  const untouchedPage = await untouchedContext.newPage();
  await registerAccount(
    untouchedPage,
    `start-untouched-${runId}@example.com`,
    "Uma",
    "Untouched",
  );
  const untouchedToken = (await readSession(untouchedPage)).access;
  const joinedUntouched = await apiJson(
    request,
    "POST",
    `/events/participants?code=${event.code}`,
    untouchedToken,
    {},
  );
  expect(joinedUntouched.response.status()).toBe(201);
  expect(joinedUntouched.payload.participant.availabilityInperson).toEqual(
    allAvailable,
  );
  expect(joinedUntouched.payload.participant.availabilityVirtual).toEqual(
    allAvailable,
  );

  return { untouchedToken, joinedUntouched, untouchedPage, untouchedContext };
}

async function verifyBusyEditor({
  untouchedAccount,
  initial,
  page,
  changed,
  painterAccount,
}) {
  const { untouchedPage, untouchedContext } = untouchedAccount;
  const { event } = initial;
  const { startingDetail } = changed;
  const { painterContext } = painterAccount;

  // A Busy-start event shows the legacy editor: nothing selected, the
  // Available brush ready, and "Mark all Busy" as the reset.
  await untouchedPage.goto(`/event?code=${event.code}`);
  await expect(untouchedPage.getByText(/Welcome, Uma Untouched/)).toBeVisible();
  const untouchedGrid = untouchedPage.getByRole("grid", {
    name: "Availability",
  });
  await expect(unselectedCells(untouchedGrid)).toHaveCount(event.slotCount);
  await expect(selectedCells(untouchedGrid)).toHaveCount(0);
  const untouchedBrush = untouchedPage.getByRole("group", {
    name: "Availability status",
  });
  await expect(
    untouchedBrush.getByRole("button", { name: "Available", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    untouchedBrush.getByRole("button", { name: "Busy", exact: true }),
  ).toHaveAttribute("aria-pressed", "false");
  await expect(
    untouchedPage.getByRole("button", { name: "Mark all Busy" }),
  ).toBeVisible();
  await expect(
    untouchedPage.getByRole("button", { name: "Apply Available to all" }),
  ).toBeVisible();
  await expect(
    untouchedPage.getByRole("button", { name: "Mark all Available" }),
  ).toHaveCount(0);
  await expect(
    untouchedPage.getByText(
      "Every time starts as Available. Paint Busy over the times that do not work for you.",
    ),
  ).toHaveCount(0);
  await expect(
    untouchedPage.getByText(
      "Choose a status, then click or drag across the times below.",
    ),
  ).toBeVisible();

  await page.reload();
  await expect(
    page.getByRole("heading", { level: 2, name: event.name }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Show all details" }).click();
  await expect(startingDetail).toContainText("Busy");

  await untouchedContext.close();
  await painterContext.close();
}

module.exports = { joinWithoutEditing, verifyBusyEditor };
