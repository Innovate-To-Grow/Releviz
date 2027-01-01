const { expect } = require("@playwright/test");
const { temporaryAccountState } = require("../database/temporary");
const { reviewEmail, continueToConfirm } = require("../workspace/email");
const {
  participantActions,
  expectToast,
} = require("../workspace/participants");

async function importAndInvite({ page, invitation }) {
  const { temporaryEmail, eventCode, eventName } = invitation;

  // The import sheet walks through Source, Columns, Review and Done.
  await participantActions(page)
    .getByRole("button", { name: "Import", exact: true })
    .click();
  const importSheet = page.getByRole("dialog", {
    name: "Import participants",
  });
  await importSheet
    .getByRole("tab", { name: "Paste from a spreadsheet" })
    .click();
  await importSheet
    .getByLabel("Pasted participant rows")
    .fill(
      "name\temail\tgroup\tweight\tincluded\n" +
        `Temporary Taylor\t${temporaryEmail}\tE2E Group\t0.5\ttrue`,
    );
  await importSheet
    .getByRole("button", { name: "Continue", exact: true })
    .click();
  await expect(
    importSheet.getByText(
      "Check which column fills each field. We matched them by their headers.",
    ),
  ).toBeVisible();
  await importSheet.getByRole("button", { name: "Preview rows" }).click();
  await expect(importSheet.getByLabel("Email for row 2")).toHaveValue(
    temporaryEmail,
  );
  await expect(importSheet.getByText("Ready", { exact: true })).toBeVisible();
  // An import never emails anyone itself: the Done step hands the people
  // it added to the same review every invitation goes through.
  await expect(
    importSheet.getByLabel("Email invitations to the people this import adds"),
  ).toHaveCount(0);
  await importSheet
    .getByRole("button", { name: "Import 1 person", exact: true })
    .click();
  await expect(
    importSheet.getByText(
      "Imported 1 people: 1 added, 0 updated. No invitations were sent.",
    ),
  ).toBeVisible();
  await expect(
    importSheet.getByRole("button", { name: "Back to participants" }),
  ).toBeVisible();
  await importSheet
    .getByRole("button", { name: "Review and send invitations (1)…" })
    .click();
  await expect(importSheet).toHaveCount(0);
  await expectToast(
    page,
    "Imported 1 people: 1 added, 0 updated. No invitations were sent.",
  );

  // The review shows Taylor's invitation as Taylor gets it, with a
  // stand-in for the private link, and sends nothing on its own.
  const importInviteDialog = page.getByRole("dialog", {
    name: "Send invitations",
  });
  const previewLink = `${new URL(page.url()).origin}/temp-access?code=${eventCode}&invitation=preview`;
  const invitationEnvelope = await reviewEmail(importInviteDialog, {
    summary: ["1 will get an invitation now"],
    to: `Temporary Taylor <${temporaryEmail}>`,
    subject: `Share your availability for ${eventName}`,
    heading: "You're invited",
    link: { name: "Share your availability", href: previewLink },
    notice:
      "This private link is only for you and only grants access to this event. Please do not forward it.",
    text: [
      `Link: ${previewLink}`,
      "Open the link to share your availability. It is private to you and only grants access to this event, so please do not forward it.",
    ],
  });
  // The link alone opens the schedule, so the email promises no code.
  expect(invitationEnvelope.text).not.toMatch(/six-digit|verification code/i);
  await expect(
    importInviteDialog.getByText(
      "Shown for Temporary Taylor. Each person gets their own private link.",
    ),
  ).toBeVisible();
  expect(
    temporaryAccountState({ code: eventCode, email: temporaryEmail }),
  ).toEqual(
    expect.objectContaining({
      invitationJobCount: 0,
      invitationFirstSent: false,
    }),
  );
  // Back leaves the confirmation without sending and returns to Continue.
  await continueToConfirm(
    importInviteDialog,
    "Send 1 invitation now?",
    "Send 1 invitation",
  );
  await expect(
    importInviteDialog.getByText(
      `Subject: Share your availability for ${eventName} · 1 recipient`,
    ),
  ).toBeVisible();
  await importInviteDialog.getByRole("button", { name: "Back" }).click();
  await expect(
    importInviteDialog.getByRole("button", { name: "Continue" }),
  ).toBeFocused();
  const sendImportInvitation = await continueToConfirm(
    importInviteDialog,
    "Send 1 invitation now?",
    "Send 1 invitation",
  );
  const invitationStartedAt = Date.now() - 1000;
  await sendImportInvitation.click();
  await expect(importInviteDialog).toHaveCount(0);
  await expectToast(page, "Queued 1 invitation.");
  const eventDeliveryProgress = page.getByLabel("Event delivery progress");
  await expect(eventDeliveryProgress).toBeVisible();

  return { invitationStartedAt, invitationEnvelope, eventDeliveryProgress };
}

module.exports = { importAndInvite };
