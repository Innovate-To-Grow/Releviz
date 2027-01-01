const { expect } = require("@playwright/test");
const { apiJson } = require("../helpers/events");
const {
  expectToast,
  participantSummary,
  participantRow,
} = require("../workspace/participants");

async function filterAndCountGroup({ page, people }) {
  const { adaRow, ownRow } = people;

  // A group is created from the Group filter, and one selected person is
  // put in it through the selection bar's picker.
  await page.getByRole("button", { name: "Group: Everyone" }).click();
  await page.getByRole("button", { name: "+ New group" }).click();
  const newGroupDialog = page.getByRole("dialog", { name: "New group" });
  await newGroupDialog
    .getByRole("textbox", { name: "Group name" })
    .fill("Team A");
  await newGroupDialog.getByRole("button", { name: "Create" }).click();
  await expect(newGroupDialog).toHaveCount(0);
  await expectToast(page, "Created group Team A.");
  await adaRow.getByLabel("Select Ada Typo").check();
  const selectionBar = page.getByRole("region", { name: "Selected people" });
  await expect(selectionBar).toContainText("1 selected");
  await selectionBar.getByRole("button", { name: "Groups…" }).click();
  const adaPicker = page.getByRole("dialog", {
    name: "Groups for 1 selected people",
  });
  await adaPicker.getByRole("checkbox", { name: "Team A" }).check();
  await adaPicker.getByRole("button", { name: "Apply" }).click();
  await expect(adaPicker).toHaveCount(0);
  await expectToast(page, "Updated groups for 1 person.");
  await expect(adaRow.locator(".participants-table__groups")).toHaveText(
    "Team A",
  );
  await selectionBar.getByRole("button", { name: "Clear" }).click();
  await expect(selectionBar).toHaveCount(0);

  // The Group filter narrows the list to that group; the chip clears it.
  await page.getByRole("button", { name: "Group: Everyone" }).click();
  await page.getByRole("radio", { name: "Team A" }).click();
  await expect(participantSummary(page)).toContainText("Showing 1 of 3 people");
  await expect(participantRow(page, "Ben Leaving")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Remove filter Group: Team A" }),
  ).toBeVisible();
  await page
    .locator("#organizer-roster")
    .getByRole("button", { name: "Clear all" })
    .click();
  await expect(participantSummary(page)).toContainText("3 people");
  await expect(participantRow(page, "Ben Leaving")).toBeVisible();

  // One group alone counts in the results; the banner brings everyone
  // back.
  await page.getByRole("button", { name: "Group: Everyone" }).click();
  await page.getByRole("button", { name: "Manage groups…" }).click();
  const groupsPanel = page.getByRole("dialog", {
    name: "Groups",
    exact: true,
  });
  const teamRow = groupsPanel.locator("tr", { hasText: "Team A" });
  await expect(teamRow).toContainText("1 person");
  await teamRow.getByRole("button", { name: "Actions for Team A" }).click();
  await page.getByRole("menuitem", { name: "Count only this group…" }).click();
  const countOnlyDialog = page.getByRole("dialog", {
    name: "Count only Team A in the results?",
  });
  await expect(countOnlyDialog).toContainText(
    "2 people outside Team A will be left out. Weights don't change.",
  );
  await countOnlyDialog
    .getByRole("button", { name: "Count only this group" })
    .click();
  await expect(countOnlyDialog).toHaveCount(0);
  await expectToast(page, "Only Team A counts in the results now.");
  await expect(
    teamRow.locator(".participants-groups-table__counted"),
  ).toContainText("All");
  await groupsPanel.getByRole("button", { name: "Close", exact: true }).click();
  await expect(groupsPanel).toHaveCount(0);
  await expect(adaRow).not.toContainText("Left out of results");
  await expect(participantRow(page, "Ben Leaving")).toContainText(
    "Left out of results",
  );
  await expect(ownRow).toContainText("Left out of results");
  const leftOutBanner = page.getByText("2 people are left out of the results.");
  await expect(leftOutBanner).toBeVisible();
  await page.getByRole("button", { name: "Count everyone again" }).click();
  await expectToast(page, "Everyone counts in the results again.");
  await expect(leftOutBanner).toHaveCount(0);
  await expect(participantRow(page, "Ben Leaving")).not.toContainText(
    "Left out of results",
  );
  await expect(ownRow).not.toContainText("Left out of results");
}

async function removeParticipant({ page, request, people }) {
  const { eventCode, organizerSession, fixedEmail, organizerEmail } = people;

  // Removing asks first, then deletes the row and its invitation.
  await participantRow(page, "Ben Leaving")
    .getByRole("button", { name: "Actions for Ben Leaving" })
    .click();
  await page.getByRole("menuitem", { name: "Remove from event…" }).click();
  const removeDialog = page.getByRole("dialog", {
    name: "Remove Ben Leaving from the event?",
  });
  await expect(
    removeDialog.getByRole("button", { name: "Cancel" }),
  ).toBeFocused();
  await removeDialog.getByRole("button", { name: "Remove person" }).click();
  await expectToast(page, "Ben Leaving was removed from the event.");
  await expect(participantRow(page, "Ben Leaving")).toHaveCount(0);

  const roster = await apiJson(
    request,
    "GET",
    `/events/roster?code=${eventCode}`,
    organizerSession.access,
  );
  expect(roster.response.status()).toBe(200);
  expect(roster.payload.organizerOnRoster).toBe(true);
  expect(
    roster.payload.participants.map((participant) => participant.email).sort(),
  ).toEqual([fixedEmail, organizerEmail].sort());
}

module.exports = { filterAndCountGroup, removeParticipant };
