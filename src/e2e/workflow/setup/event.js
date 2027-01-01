const { expect } = require("@playwright/test");
const { expectAccessible } = require("../../helpers/accessibility");
const { registerAccount, readSession } = require("../../helpers/account");
const {
  fillTextbox,
  selectOption,
  expandAdvancedOptions,
} = require("../../helpers/controls");
const { datetimeLocalHoursFromNow, apiJson } = require("../../helpers/events");
const { expectToast } = require("../../workspace/participants");

async function configureScaledEvent({ page, request }) {
  const runId = `${Date.now()}-${Math.round(Math.random() * 100_000)}`;
  const organizerEmail = `organizer-${runId}@example.com`;
  const participantEmail = `participant-${runId}@example.com`;
  const manualEmail = `manual-${runId}@example.com`;
  const eventName = `E2E Planning ${runId}`;

  await registerAccount(page, organizerEmail, "Olivia", "Organizer");
  await expectAccessible(page, "organizer dashboard");
  await page.getByRole("link", { name: "Create New Event" }).click();
  await expect(page).toHaveURL(/\/create$/);
  await expect(
    page.getByRole("heading", { name: "Create event" }),
  ).toBeVisible();
  await expectAccessible(page, "create event");
  await fillTextbox(page, "Event Name", eventName);
  await fillTextbox(page, "Location / Address", "E2E Room");
  await selectOption(page, "Event timezone", "UTC");
  // Participants start Available by default. This flow drives the editor
  // from a Busy start (paint Available, "Mark all Busy", a tap turns a slot
  // on), so it opts into the legacy start here; the default itself is
  // covered by starting-availability.spec.js.
  await expect(page.getByLabel("Participants start as")).toHaveValue(
    "available",
  );
  await selectOption(
    page,
    "Participants start as",
    "Busy (they mark the times that work)",
    "busy",
  );
  await page.getByLabel("Meeting Duration").fill("60");
  // The deadline is a main setting: filling it needs no Advanced options.
  await page
    .getByLabel("Response Deadline")
    .fill(datetimeLocalHoursFromNow(48));
  // Reminders are counted back from it and stay folded away until asked for.
  await expandAdvancedOptions(page);
  await expect(page.getByLabel("Reminder Hours Before Deadline")).toBeVisible();
  await page.getByRole("button", { name: "Create Event" }).click();
  await page.waitForURL(/\/event\?code=/);
  const eventCode = new URL(page.url()).searchParams.get("code");
  expect(eventCode).toMatch(/^[A-Z0-9]+$/);
  await expect(
    page.getByRole("heading", { level: 2, name: eventName }),
  ).toBeVisible();
  // The lifecycle summary sits beside the controls from first paint.
  await expect(
    page.getByText("This event is active and accepting responses."),
  ).toBeVisible();
  await expectAccessible(page, "organizer event");

  // Groups can be set up before anyone is on the list, from the empty
  // state's link into the Groups panel. This one is deleted again straight
  // away so the group checks further down still see only the groups the
  // import and the organizer create later.
  await expect(
    page.getByRole("heading", { name: "No participants yet" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Create a group" }).click();
  const groupsPanel = page.getByRole("dialog", {
    name: "Groups",
    exact: true,
  });
  await expect(groupsPanel.getByText(/No groups yet/)).toBeVisible();
  await groupsPanel.getByRole("button", { name: "+ New group" }).click();
  await groupsPanel.getByLabel("New group name").fill("E2E Early");
  await groupsPanel
    .getByRole("button", { name: "Create", exact: true })
    .click();
  await expectToast(page, "Created group E2E Early.");
  const earlyGroupRow = groupsPanel.locator("tr", { hasText: "E2E Early" });
  await expect(earlyGroupRow).toContainText("0 people");
  await earlyGroupRow
    .getByRole("button", { name: "Actions for E2E Early" })
    .click();
  await page.getByRole("menuitem", { name: "Delete group…" }).click();
  const earlyGroupDialog = page.getByRole("dialog", {
    name: "Delete group E2E Early?",
  });
  await earlyGroupDialog.getByRole("button", { name: "Delete group" }).click();
  await expectToast(page, "Deleted E2E Early.");
  await expect(earlyGroupDialog).toHaveCount(0);
  await expect(earlyGroupRow).toHaveCount(0);
  await expect(groupsPanel.getByText(/No groups yet/)).toBeVisible();
  await groupsPanel.getByRole("button", { name: "Close", exact: true }).click();
  await expect(groupsPanel).toHaveCount(0);

  const organizerSession = await readSession(page);
  const eventDefinitionResponse = await apiJson(
    request,
    "GET",
    `/events?code=${eventCode}`,
    organizerSession.access,
  );
  expect(eventDefinitionResponse.response.status()).toBe(200);
  const eventDefinition = eventDefinitionResponse.payload.event;
  expect(eventDefinition.slotMinutes).toBe(30);
  expect(eventDefinition.meetingDurationMinutes).toBe(60);
  expect(eventDefinition.status).toBe("active");
  expect(eventDefinition.startingAvailability).toBe("busy");
  expect(eventDefinition.slotCount).toBeGreaterThan(0);

  return {
    participantEmail,
    organizerEmail,
    eventCode,
    organizerSession,
    manualEmail,
    eventDefinition,
    eventName,
    groupsPanel,
  };
}

module.exports = { configureScaledEvent };
