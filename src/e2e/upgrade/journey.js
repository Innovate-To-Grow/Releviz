const { upgradeAccount } = require("./account");
const {
  inviteAnotherParticipant,
} = require("../invitations/additional-invitation");
const { createInvitationEvent } = require("../invitations/event");
const { importAndInvite } = require("../invitations/import");
const { checkUpgradedResponse } = require("./ownership");
const { checkSentInvitation } = require("../invitations/receipt");
const { submitSharedResponse } = require("./response");

async function exerciseTemporaryAccess({ browser, page, request }) {
  const invitation = await createInvitationEvent({ page, request });
  const delivery = await importAndInvite({ page, invitation });
  const recipient = await checkSentInvitation({
    request,
    invitation,
    page,
    delivery,
  });
  const temporary = await submitSharedResponse({
    browser,
    recipient,
    invitation,
    page,
    request,
  });
  await upgradeAccount({ temporary, invitation, request });
  await checkUpgradedResponse({
    recipient,
    page,
    request,
    invitation,
    temporary,
  });
  await inviteAnotherParticipant({
    accessPath: recipient.accessPath,
    invitation,
    page,
    request,
    delivery,
    temporary,
  });
}

module.exports = { exerciseTemporaryAccess };
