const { enterParticipants } = require("./entries");
const { filterAndCountGroup, removeParticipant } = require("./groups");

const { checkResponseFilters } = require("./responses");

async function exerciseRosterCorrections({ page, request }) {
  const people = await enterParticipants({ page });
  await checkResponseFilters({ page, people });
  await filterAndCountGroup({ page, people });
  await removeParticipant({ page, request, people });
}

module.exports = { exerciseRosterCorrections };
