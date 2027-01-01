const { checkAutosaveRecovery } = require("../drafts/conflicts");
const {
  holdAutosaveOnLink,
  holdAutosaveOnBack,
} = require("../drafts/navigation");
const { paintInitialDraft } = require("../drafts/painting");
const { submitAndCheckResults } = require("../drafts/submission");
const { cancelMeeting } = require("../meetings/cancellation");
const { confirmAndDownload } = require("../meetings/confirmation");
const { confirmReplacement } = require("../meetings/replacement");
const { reviewFirstFinalization } = require("../meetings/review");
const { removeGroupAndCheckRoster } = require("../roster/groups");
const { closeAndReactivate } = require("../roster/lifecycle");
const { editGroupMembership } = require("../roster/membership");
const { reviewAndSendReminder } = require("../roster/reminders");
const { editMemberWeights } = require("../roster/weights");
const { configureScaledEvent } = require("./event");
const { openInvitations } = require("./invitations");

async function exerciseScaledEvent({ browser, page, request }) {
  const fixture = await configureScaledEvent({ page, request });
  const attendee = await openInvitations({ browser, fixture, request });
  const response = await paintInitialDraft({ attendee, request, fixture });
  const navigation = await holdAutosaveOnLink({
    response,
    fixture,
    attendee,
    request,
  });
  await holdAutosaveOnBack({
    attendee,
    navigation,
    request,
    fixture,
    response,
  });
  const recovery = await checkAutosaveRecovery({
    attendee,
    navigation,
    response,
    request,
    fixture,
  });
  const submitted = await submitAndCheckResults({
    fixture,
    request,
    response,
    recovery,
    attendee,
  });
  await reviewAndSendReminder({ page, fixture, request });
  const roster = await editMemberWeights({
    attendee,
    fixture,
    page,
    request,
    response,
  });
  const membership = await editGroupMembership({ page, fixture, roster });
  await removeGroupAndCheckRoster({
    page,
    roster,
    membership,
    fixture,
    request,
  });
  const lifecycle = await closeAndReactivate({
    request,
    roster,
    fixture,
    response,
    submitted,
  });
  const review = await reviewFirstFinalization({ fixture, page, request });
  const confirmation = await confirmAndDownload({
    page,
    fixture,
    review,
    request,
  });
  await cancelMeeting({ page, fixture, request, confirmation });
  await confirmReplacement({
    fixture,
    page,
    confirmation,
    request,
    response,
    submitted,
    lifecycle,
    attendee,
  });
}

module.exports = { exerciseScaledEvent };
