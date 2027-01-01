const { test } = require("@playwright/test");
const { exerciseBlockedTimes } = require("../blocked/journey");
const { exerciseHybridCalendar } = require("./hybrid");
const { exerciseWeeklyCalendar } = require("../weekly/journey");

// The organizer's meeting-time calendar: weighted shading, week and date
// paging, picking any slot-aligned window by pointer or keyboard, ranked
// windows drawn on the grid, and finalizing a custom window. Events and
// responses are seeded through the API so the assertions are deterministic;
// the browser only drives what the calendar itself does.

test.describe("Organizer meeting-time calendar", () => {
  test(
    "shades, navigates, picks and finalizes windows on a weekly event",
    exerciseWeeklyCalendar,
  );
  test(
    "switches channels and pages through specific dates on a hybrid event",
    exerciseHybridCalendar,
  );
  test(
    "greys out organizer-blocked times, keeps them out of ranked windows, and lets the organizer paint more",
    exerciseBlockedTimes,
  );
});
