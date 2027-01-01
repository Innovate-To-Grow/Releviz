const { finalizeCustomTime, checkPhoneViewport } = require("./confirmation");
const { chooseAnotherTime } = require("./other-times");
const { openRankedTimes } = require("./rankings");
const { seedWeeklyAvailability } = require("./seed");
const { pickByPointerAndKeyboard } = require("./selection");
const { checkWeightedShares } = require("./weighting");

async function exerciseWeeklyCalendar({ browser, page, request }) {
  const fixture = await seedWeeklyAvailability({ page, request });
  const workspace = await openRankedTimes({ page, fixture });
  const weeks = await checkWeightedShares({ page, fixture, workspace });
  const selection = await pickByPointerAndKeyboard({
    page,
    workspace,
    weeks,
    fixture,
  });
  await chooseAnotherTime({ page, workspace, selection });
  await finalizeCustomTime({ page, workspace, weeks, fixture, request });
  await checkPhoneViewport({ browser, page, fixture });
}

module.exports = { exerciseWeeklyCalendar };
