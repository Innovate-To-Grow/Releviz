const { startUnblockedEvent } = require("./fresh-event");
const { paintAndSave } = require("./painting");
const { seedBlockedTimes } = require("./seed");
const { checkBlockedWindows, checkSavedBlocks } = require("./windows");

async function exerciseBlockedTimes({ page, request }) {
  const fixture = await seedBlockedTimes({ page, request });
  const workspace = await checkBlockedWindows({ page, fixture });
  await paintAndSave({ page, workspace, fixture, request });
  await checkSavedBlocks({ page, workspace });
  await startUnblockedEvent({ page, fixture });
}

module.exports = { exerciseBlockedTimes };
