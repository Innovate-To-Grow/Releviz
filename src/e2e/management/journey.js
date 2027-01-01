const { manageCopy } = require("./copy");
const { resetSchedule } = require("./edit");
const { prepareSubmittedEvent } = require("./seed");

async function manageOrganizerEvents({ page, request }) {
  const fixture = await prepareSubmittedEvent({ page, request });
  await resetSchedule({ page, fixture, request });
  await manageCopy({ page, fixture, request });
}

module.exports = { manageOrganizerEvents };
