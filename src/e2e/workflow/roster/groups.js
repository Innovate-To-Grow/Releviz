const { expect } = require("@playwright/test");
const { apiJson } = require("../../helpers/events");
const { expectToast } = require("../../workspace/participants");

async function removeGroupAndCheckRoster({
  page,
  roster,
  membership,
  fixture,
  request,
}) {
  const { selectionBar, groupRow } = roster;
  const { manualGroupsCell, secondGroupRow } = membership;
  const { groupsPanel, eventCode, organizerSession, manualEmail } = fixture;

  // A group can also be created from inside the picker, ticked for the
  // selection at once. Deleting a group asks in the page first; a
  // throwaway group with one member shows the delete keeps that person and
  // their other groups, so the checks below still see only E2E Group and
  // E2E Second.
  await page.getByLabel("Select Manual Participant").check();
  await selectionBar.getByRole("button", { name: "Groups…" }).click();
  const throwawayPicker = page.getByRole("dialog", {
    name: "Groups for 1 selected people",
  });
  await throwawayPicker.getByRole("button", { name: "+ New group" }).click();
  await throwawayPicker.getByLabel("New group name").fill("E2E Throwaway");
  await throwawayPicker
    .getByRole("button", { name: "Create", exact: true })
    .click();
  await expectToast(page, "Created group E2E Throwaway.");
  await expect(
    throwawayPicker.getByRole("checkbox", { name: "E2E Throwaway" }),
  ).toBeChecked();
  await throwawayPicker.getByRole("button", { name: "Apply" }).click();
  await expect(throwawayPicker).toHaveCount(0);
  await expectToast(page, "Updated groups for 1 person.");
  await expect(manualGroupsCell).toContainText("E2E Throwaway");
  await page.getByLabel("Select Manual Participant").uncheck();
  await page.getByRole("button", { name: "Group: Everyone" }).click();
  await page.getByRole("button", { name: "Manage groups…" }).click();
  const throwawayGroupRow = groupsPanel.locator("tr", {
    hasText: "E2E Throwaway",
  });
  await expect(throwawayGroupRow).toContainText("1 person");
  const askToDeleteThrowaway = async () => {
    await throwawayGroupRow
      .getByRole("button", { name: "Actions for E2E Throwaway" })
      .click();
    await page.getByRole("menuitem", { name: "Delete group…" }).click();
  };
  await askToDeleteThrowaway();
  const deleteGroupDialog = page.getByRole("dialog", {
    name: "Delete group E2E Throwaway?",
  });
  await expect(deleteGroupDialog).toContainText(
    "People stay on the participant list.",
  );
  await expect(
    deleteGroupDialog.getByRole("button", { name: "Cancel" }),
  ).toBeFocused();
  await deleteGroupDialog.getByRole("button", { name: "Cancel" }).click();
  await expect(deleteGroupDialog).toHaveCount(0);
  await expect(throwawayGroupRow).toContainText("1 person");
  await askToDeleteThrowaway();
  await deleteGroupDialog.getByRole("button", { name: "Delete group" }).click();
  await expectToast(page, "Deleted E2E Throwaway.");
  await expect(deleteGroupDialog).toHaveCount(0);
  await expect(throwawayGroupRow).toHaveCount(0);
  await expect(secondGroupRow).toContainText("1 person");
  await expect(groupRow).toContainText("2 people");
  await groupsPanel.getByRole("button", { name: "Close", exact: true }).click();
  await expect(groupsPanel).toHaveCount(0);
  await expect(manualGroupsCell).toHaveText("E2E Group, E2E Second");
  await expect(page.getByLabel("Select Manual Participant")).toBeVisible();

  const rosterAfterGroups = await apiJson(
    request,
    "GET",
    `/events/roster?code=${eventCode}`,
    organizerSession.access,
  );
  expect(rosterAfterGroups.response.status()).toBe(200);
  const manualAfterGroups = rosterAfterGroups.payload.participants.find(
    (participant) => participant.email === manualEmail,
  );
  expect(manualAfterGroups.groups.map((group) => group.name)).toEqual([
    "E2E Group",
    "E2E Second",
  ]);
  expect(manualAfterGroups.group).toBe("E2E Group; E2E Second");
  expect(
    rosterAfterGroups.payload.stats.groups.map((group) => [
      group.name,
      group.count,
    ]),
  ).toEqual([
    ["E2E Group", 2],
    ["E2E Second", 1],
  ]);
}

module.exports = { removeGroupAndCheckRoster };
