import { fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

// The step is found by its class (not its heading text) and toggled through
// its summary; while it is open the meeting calendar is the paint surface,
// so cells are looked up in that one grid.

export const blockedTimesDetails = () =>
  document.querySelector("details.organizer-blocked-times");

export const blockedTimesSummary = () =>
  blockedTimesDetails().querySelector("summary");

export const calendarGrid = () =>
  screen.getByRole("grid", { name: /^Meeting time calendar/ });

export const editorCell = (index) =>
  calendarGrid().querySelector(`[data-cell-idx="${index}"]`);

export const paintCell = (index) =>
  fireEvent.pointerDown(editorCell(index), {
    button: 0,
    pointerId: 1,
    pointerType: "mouse",
  });

export const saveButton = () =>
  screen.getByRole("button", { name: "Save blocked times" });

export const openBlockedTimes = async () => {
  if (!blockedTimesDetails().open) await userEvent.click(blockedTimesSummary());
  expect(blockedTimesDetails()).toHaveAttribute("open");
};

// While the step is open its tools (brush, Save, feedback) live in a bar
// under the calendar; the panel renders its own snapshot status, so the
// draft's feedback is looked up inside that bar.

export const paintBar = () =>
  screen.getByRole("region", { name: "Blocked times tools" });

export const blockedStatus = () => within(paintBar()).queryByRole("status");

export const blockedAlert = () => within(paintBar()).queryByRole("alert");

export const DISCARDED_MESSAGE =
  "Unsaved blocked-time marks were discarded because the event changed.";

export const STEP_DESCRIPTION =
  "While this step is open, paint on the calendar above to mark the parts of each day that are not available for this event. Participants see these times greyed out. The brush and Save stay in the bar under the calendar.";
