const { expect } = require("@playwright/test");
const {
  expectToast,
  openPersonPanel,
} = require("../../workspace/participants");

async function editGroupMembership({ page, fixture, roster }) {
  const { groupsPanel } = fixture;
  const { selectionBar, manualParticipantCard, registeredParticipantCard } =
    roster;

  // Groups exist on their own: create an empty one from the Groups panel,
  // then add one selected person to it without leaving E2E Group.
  await page.getByRole("button", { name: "Group: Everyone" }).click();
  await page.getByRole("button", { name: "Manage groups…" }).click();
  await groupsPanel.getByRole("button", { name: "+ New group" }).click();
  await groupsPanel.getByLabel("New group name").fill("E2E Second");
  await groupsPanel
    .getByRole("button", { name: "Create", exact: true })
    .click();
  await expectToast(page, "Created group E2E Second.");
  const secondGroupRow = groupsPanel.locator("tr", { hasText: "E2E Second" });
  await expect(secondGroupRow).toContainText("0 people");
  await groupsPanel.getByRole("button", { name: "Close", exact: true }).click();
  await expect(groupsPanel).toHaveCount(0);
  await page.getByLabel("Select Manual Participant").check();
  await selectionBar.getByRole("button", { name: "Groups…" }).click();
  const manualPicker = page.getByRole("dialog", {
    name: "Groups for 1 selected people",
  });
  await expect(
    manualPicker.getByRole("checkbox", { name: "E2E Group" }),
  ).toBeChecked();
  const manualInSecond = manualPicker.getByRole("checkbox", {
    name: "E2E Second",
  });
  await expect(manualInSecond).not.toBeChecked();
  await manualInSecond.check();
  await manualPicker.getByRole("button", { name: "Apply" }).click();
  await expect(manualPicker).toHaveCount(0);
  await expectToast(page, "Updated groups for 1 person.");
  const manualGroupsCell = manualParticipantCard.locator(
    ".participants-table__groups",
  );
  await expect(manualGroupsCell).toHaveText("E2E Group, E2E Second");
  await page.getByLabel("Select Manual Participant").uncheck();
  await expect(selectionBar).toHaveCount(0);

  // One person's groups are edited in their panel: the picker stages the
  // change and nothing is saved until Save. Every group puts the person in
  // every group, including groups created later.
  const patPanel = await openPersonPanel(page, "Pat Participant");
  const patGroups = patPanel.getByRole("list", { name: "Groups" });
  const patGroupsCell = registeredParticipantCard.locator(
    ".participants-table__groups",
  );
  await expect(patGroups).toHaveText("E2E Group");
  const pickPatGroups = async (change) => {
    await patPanel.getByRole("button", { name: "+ Add to group" }).click();
    const picker = page.getByRole("dialog", {
      name: "Groups for Pat Participant",
    });
    await change(picker);
    await picker.getByRole("button", { name: "Apply" }).click();
    await expect(picker).toHaveCount(0);
  };
  const savePat = async () => {
    await patPanel.getByRole("button", { name: "Save", exact: true }).click();
    await expectToast(page, "Saved.");
  };
  await pickPatGroups((picker) =>
    picker.getByRole("checkbox", { name: "E2E Second" }).check(),
  );
  await expect(patGroups).toContainText("E2E Second");
  // Nothing is saved until the organizer says so.
  await expect(patGroupsCell).toHaveText("E2E Group");
  await savePat();
  await expect(patGroupsCell).toHaveText("E2E Group, E2E Second");
  await pickPatGroups((picker) =>
    picker.getByRole("checkbox", { name: "E2E Second" }).uncheck(),
  );
  await savePat();
  await expect(patGroupsCell).toHaveText("E2E Group");
  const everyGroup = (picker) =>
    picker.getByRole("checkbox", {
      name: "Every group, including groups added later",
    });
  await pickPatGroups(async (picker) => {
    await everyGroup(picker).check();
    await expect(
      picker.getByRole("checkbox", { name: "E2E Second" }),
    ).toBeDisabled();
  });
  await expect(patGroups).toHaveText(
    "Every group, including groups added later",
  );
  await savePat();
  await expect(patGroupsCell).toHaveText("Every group");
  await pickPatGroups((picker) => everyGroup(picker).uncheck());
  await expect(patGroups).toHaveText("E2E Group");
  await savePat();
  await expect(patGroupsCell).toHaveText("E2E Group");
  await patPanel.getByRole("button", { name: "Cancel" }).click();
  await expect(patPanel).toHaveCount(0);

  return { manualGroupsCell, secondGroupRow };
}

module.exports = { editGroupMembership };
