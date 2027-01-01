const { expect } = require("@playwright/test");
const { registerAccount, readSession } = require("../helpers/account");
const { fillTextbox } = require("../helpers/controls");
const { apiJson } = require("../helpers/events");
const {
  responseBadge,
  openAddPanel,
  addPerson,
  participantRow,
  expectToast,
  LIVE_SYNC_TIMEOUT_MS,
} = require("./participants");

async function claimResponse({ browser, page, request }) {
  const runId = `${Date.now()}-${Math.round(Math.random() * 100_000)}`;
  const organizerEmail = `full-organizer-${runId}@example.com`;
  const participantEmail = `fiona-${runId}@example.com`;
  const eventName = `Full account roster ${runId}`;
  const participantName = "Full Fiona";

  const participantContext = await browser.newContext();
  const participantPage = await participantContext.newPage();
  await registerAccount(participantPage, participantEmail, "Fiona", "Full");
  const participantSession = await readSession(participantPage);

  await registerAccount(page, organizerEmail, "Owen", "Organizer");
  await page.getByRole("link", { name: "Create New Event" }).click();
  await fillTextbox(page, "Event Name", eventName);
  await page.getByRole("button", { name: "Create Event" }).click();
  await page.waitForURL(/\/event\?code=/);
  const eventCode = new URL(page.url()).searchParams.get("code");
  expect(eventCode).toMatch(/^[A-Z0-9]+$/);
  const organizerSession = await readSession(page);

  const addPanel = await openAddPanel(page);
  await addPerson(addPanel, participantName, participantEmail);
  const fullRow = participantRow(page, participantName);
  await expect(fullRow).toContainText(participantEmail);
  await expect(responseBadge(fullRow)).toHaveText("Not invited");
  // The result's Open link goes to the person panel, which says how the
  // row is answered and opens the schedule editor from there.
  await addPanel.getByRole("button", { name: "Open", exact: true }).click();
  await expect(addPanel).toHaveCount(0);
  const fullPanel = page.getByRole("dialog", {
    name: participantName,
    exact: true,
  });
  await expect(fullPanel).toBeVisible();
  await expect(
    fullPanel.getByText(
      "Has a Releviz account. You can enter their schedule until they answer themselves.",
    ),
  ).toBeVisible();
  await fullPanel.getByRole("button", { name: "Edit schedule" }).click();
  await expect(fullPanel).toHaveCount(0);
  const organizerDrawer = page.getByRole("dialog", {
    name: `Edit ${participantName}'s schedule`,
  });
  await expect(organizerDrawer).toBeVisible();
  await expect(
    organizerDrawer.getByText("Full account · not responded yet"),
  ).toBeVisible();
  await organizerDrawer
    .getByRole("button", { name: "Submit on behalf" })
    .click();
  await expect(organizerDrawer.getByText("Schedule submitted.")).toBeVisible();

  // Entering the response is not an acceptance: the invitation stays
  // not sent and the organizer keeps the right to edit it. The row itself
  // reads Submitted, which outranks every invitation stage.
  await expect(responseBadge(fullRow)).toHaveText("Submitted");
  const rosterAfterSubmit = await apiJson(
    request,
    "GET",
    `/events/roster?code=${eventCode}`,
    organizerSession.access,
  );
  expect(rosterAfterSubmit.response.status()).toBe(200);
  expect(
    rosterAfterSubmit.payload.participants.find(
      (participant) => participant.email === participantEmail,
    ),
  ).toEqual(
    expect.objectContaining({
      memberId: participantSession.user.id,
      accountAccess: "full",
      canOrganizerEditAvailability: true,
      submitted: true,
      invitationStatus: "not_sent",
    }),
  );

  // With the drawer still open, Fiona saves her own answers, which makes
  // the response hers.
  const ownState = await apiJson(
    request,
    "GET",
    `/events/participants?code=${eventCode}`,
    participantSession.access,
  );
  expect(ownState.response.status()).toBe(200);
  const ownResponse = ownState.payload.participants.find(
    (participant) => participant.id === participantSession.user.id,
  );
  expect(ownResponse).toEqual(expect.objectContaining({ submitted: 1 }));
  const ownSchedule = [...ownResponse.availabilityInperson];
  ownSchedule[0] = ownSchedule[0] === 1 ? 0 : 1;
  const ownSave = await apiJson(
    request,
    "PUT",
    `/events/participants/update?code=${eventCode}&participantId=${participantSession.user.id}`,
    participantSession.access,
    {
      availabilityInperson: ownSchedule,
      expectedVersion: ownResponse.version,
    },
  );
  expect(ownSave.response.status()).toBe(200);

  // The response was submitted on Fiona's behalf, so saving it as a draft
  // asks first; the save itself is refused because the response is hers.
  await organizerDrawer.getByRole("button", { name: "Save draft" }).click();
  const draftDialog = page.getByRole("dialog", { name: "Save as a draft?" });
  await draftDialog.getByRole("button", { name: "Save as draft" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expectToast(
    page,
    `${participantName} now manages their own response, so you can no longer edit their schedule.`,
  );

  await expect(fullRow.getByText("Answers themselves")).toBeVisible({
    timeout: LIVE_SYNC_TIMEOUT_MS,
  });
  await expect(
    fullRow.getByRole("button", { name: "Edit schedule" }),
  ).toHaveCount(0);
  const rosterAfterClaim = await apiJson(
    request,
    "GET",
    `/events/roster?code=${eventCode}`,
    organizerSession.access,
  );
  expect(rosterAfterClaim.response.status()).toBe(200);
  const claimedParticipant = rosterAfterClaim.payload.participants.find(
    (participant) => participant.email === participantEmail,
  );
  expect(claimedParticipant).toEqual(
    expect.objectContaining({
      accountAccess: "full",
      canOrganizerEditAvailability: false,
    }),
  );
  const deniedUpdate = await apiJson(
    request,
    "PUT",
    `/events/participants/update?code=${eventCode}&participantId=${participantSession.user.id}`,
    organizerSession.access,
    {
      availabilityInperson: ownResponse.availabilityInperson,
      expectedVersion: claimedParticipant.version,
    },
  );
  expect(deniedUpdate.response.status()).toBe(403);
  expect(deniedUpdate.payload.errorCode).toBe(
    "organizer_edit_participant_owned",
  );

  await participantContext.close();
}

module.exports = { claimResponse };
