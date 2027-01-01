import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import RosterPanel from "@/components/schedule/RosterPanel";
import {
  fetchRoster,
  fetchRosterSchedule,
  patchRosterBulk,
} from "@/lib/api/roster";
import {
  event,
  rosterResponse,
  participant,
  second,
  scheduleResponse,
} from "@/__tests__/components/roster/support/people";

export async function renderPanel(props = {}) {
  const getToken = jest.fn().mockResolvedValue("token");
  const utils = render(
    <RosterPanel
      event={event}
      setEvent={jest.fn()}
      getToken={getToken}
      onResultsInvalidated={jest.fn()}
      onDeliveryRequestChange={jest.fn()}
      {...props}
    />,
  );
  await waitFor(() => expect(fetchRoster).toHaveBeenCalled());
  await waitFor(() =>
    expect(screen.queryByText("Loading participants…")).not.toBeInTheDocument(),
  );
  return { ...utils, getToken };
}

export async function openEditor(name = "Edit schedule") {
  fireEvent.click((await screen.findAllByRole("button", { name }))[0]);
  return screen.findByRole("dialog", {
    name: /schedule$/,
  });
}

export async function openRowMenu(name) {
  fireEvent.click(
    await screen.findByRole("button", { name: `Actions for ${name}` }),
  );
  return screen.getByRole("menu", { name: `Actions for ${name}` });
}

export const menuItem = (label) =>
  screen.getByRole("menuitem", { name: label });

// The drawers' backdrop and header button share one label; the header
// button is the one inside the dialog.

export const closeButton = (dialogName, label) =>
  within(screen.getByRole("dialog", { name: dialogName })).getByRole("button", {
    name: label,
  });

// Popovers close on a pointer press outside them.

export const closePopover = () => fireEvent.pointerDown(document.body);

// Matches text that begins with `prefix` (a function matcher, so no pattern
// is built from a variable).

const startsWith = (prefix) => (text) => text.startsWith(prefix);

// The row's title span comes before any panel or notice that repeats the
// name.

export const rowFor = (name) =>
  screen.getAllByText(startsWith(name))[0].closest("tr");

export async function openPerson(name = "Temp Person") {
  fireEvent.click(
    await screen.findByRole("button", { name: startsWith(name) }),
  );
  return screen.findByRole("dialog", { name });
}

export function toast(text) {
  return within(
    screen.getByRole("region", { name: "Notifications" }),
  ).getByText(text);
}

export async function findToast(text) {
  return within(
    screen.getByRole("region", { name: "Notifications" }),
  ).findByText(text);
}

export const resetPanel = () => {
  jest.resetAllMocks();
  document.body.style.overflow = "";
  Object.defineProperty(globalThis, "crypto", {
    configurable: true,
    value: { randomUUID: jest.fn().mockReturnValue("roster-key") },
  });
  HTMLElement.prototype.scrollIntoView = jest.fn();
  fetchRoster.mockResolvedValue(rosterResponse([participant(), second]));
  fetchRosterSchedule.mockResolvedValue(scheduleResponse());
  patchRosterBulk.mockResolvedValue({ updatedCount: 2, resultsRevision: 8 });
};
