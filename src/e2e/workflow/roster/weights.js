const { expect } = require("@playwright/test");
const { apiJson } = require("../../helpers/events");
const {
  responseBadge,
  participantRow,
  participantSummary,
  expectToast,
  openPersonPanel,
} = require("../../workspace/participants");

async function editMemberWeights({
  attendee,
  fixture,
  page,
  request,
  response,
}) {
  const { participantPage } = attendee;
  const {
    eventName,
    eventCode,
    participantEmail,
    manualEmail,
    groupsPanel,
    organizerSession,
  } = fixture;
  const { participantSession } = response;

  await participantPage.goto("/dashboard");
  await expect(
    participantPage.getByText("Events I Participate In (1)"),
  ).toBeVisible();
  await expect(participantPage.getByText(eventName)).toBeVisible();
  await participantPage.goto("/settings");
  await participantPage
    .getByRole("textbox", { name: "Last name" })
    .fill("Availability");
  await participantPage.getByRole("button", { name: "Save profile" }).click();
  await expect(participantPage.getByText("Saved")).toBeVisible();

  await page.goto("/dashboard");
  await expect(page.getByText("My Events (1)")).toBeVisible();
  await expect(page.getByText(eventName)).toBeVisible();
  await page.goto(`/event?code=${eventCode}`);
  await expect(
    page.getByRole("heading", { level: 2, name: eventName }),
  ).toBeVisible();
  const registeredParticipantCard = participantRow(page, participantEmail);
  const manualParticipantCard = participantRow(page, manualEmail);
  await expect(registeredParticipantCard).toContainText(participantEmail);
  await expect(responseBadge(registeredParticipantCard)).toHaveText(
    "Submitted",
  );
  // Manual was emailed and reminded but has not answered.
  await expect(responseBadge(manualParticipantCard)).toHaveText("Invited");

  // A weight for everyone in E2E Group: filter to the group, select the
  // page, and set it from the selection bar.
  await page.getByRole("button", { name: "Group: Everyone" }).click();
  await page.getByRole("radio", { name: "E2E Group" }).click();
  await expect(participantSummary(page)).toContainText("Showing 2 of 2 people");
  await page.getByLabel("Select everyone on this page").check();
  const selectionBar = page.getByRole("region", { name: "Selected people" });
  await expect(selectionBar).toContainText("2 selected");
  await selectionBar.getByRole("button", { name: "More" }).click();
  await page.getByRole("menuitem", { name: "Set weight…" }).click();
  const weightDialog = page.getByRole("dialog", { name: "Set weight" });
  await weightDialog.getByRole("spinbutton", { name: "Weight" }).fill("0.75");
  await weightDialog.getByRole("button", { name: "Apply" }).click();
  await expect(weightDialog).toHaveCount(0);
  await expectToast(page, "Set weight 0.75 for 2 people.");
  await expect(registeredParticipantCard).toContainText("Weight 0.75");
  await expect(manualParticipantCard).toContainText("Weight 0.75");
  await selectionBar.getByRole("button", { name: "Clear" }).click();
  await expect(selectionBar).toHaveCount(0);
  await page
    .getByRole("button", { name: "Remove filter Group: E2E Group" })
    .click();
  await expect(participantSummary(page)).toContainText("2 people ·");

  // One person's weight is set in their panel.
  const setPatWeight = async (weight) => {
    const patPanel = await openPersonPanel(page, "Pat Participant");
    await patPanel.getByRole("spinbutton", { name: "Weight" }).fill(weight);
    await patPanel.getByRole("button", { name: "Save", exact: true }).click();
    await expectToast(page, "Saved.");
    await patPanel.getByRole("button", { name: "Cancel" }).click();
    await expect(patPanel).toHaveCount(0);
    await expect(registeredParticipantCard).toContainText(`Weight ${weight}`);
  };
  await setPatWeight("0.5");

  // The Groups panel manages a whole group at once: its shared weight is
  // now mixed, and setting it re-applies one weight to every member.
  await page.getByRole("button", { name: "Group: Everyone" }).click();
  await page.getByRole("button", { name: "Manage groups…" }).click();
  const groupRow = groupsPanel.locator("tr", { hasText: "E2E Group" });
  await expect(groupRow).toContainText("2 people");
  const groupWeight = groupsPanel.getByRole("spinbutton", {
    name: "Weight for E2E Group",
  });
  await expect(groupWeight).toHaveAttribute("placeholder", "mixed");
  await expect(groupWeight).toHaveValue("");
  await groupWeight.fill("0.6");
  await groupWeight.press("Enter");
  await expectToast(page, "Set weight 0.6 for 2 people.");
  await expect(groupWeight).toHaveValue("0.6");
  await expect(groupWeight).not.toHaveAttribute("placeholder", "mixed");
  await groupsPanel.getByRole("button", { name: "Close", exact: true }).click();
  await expect(groupsPanel).toHaveCount(0);
  await expect(registeredParticipantCard).toContainText("Weight 0.6");
  await setPatWeight("0.5");

  const rosterAfterWeights = await apiJson(
    request,
    "GET",
    `/events/roster?code=${eventCode}`,
    organizerSession.access,
  );
  expect(rosterAfterWeights.response.status()).toBe(200);
  const rosterParticipant = rosterAfterWeights.payload.participants.find(
    (participant) => participant.memberId === participantSession.user.id,
  );
  expect(rosterParticipant).toEqual(
    expect.objectContaining({
      group: "E2E Group",
      weight: 0.5,
      included: true,
    }),
  );
  const manualRosterParticipant = rosterAfterWeights.payload.participants.find(
    (participant) => participant.email === manualEmail,
  );
  // The group weight (0.6) reached everyone in E2E Group; only Pat was
  // changed again afterwards.
  expect(manualRosterParticipant.weight).toBe(0.6);

  return {
    selectionBar,
    manualParticipantCard,
    registeredParticipantCard,
    groupRow,
    rosterParticipant,
  };
}

module.exports = { editMemberWeights };
