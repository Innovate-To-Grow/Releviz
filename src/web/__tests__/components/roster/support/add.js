import { fireEvent, screen, within } from "@testing-library/react";
import { participant } from "@/__tests__/components/roster/support/people";

// The create reply describes the member: its id is the member's, and it
// carries none of the roster-only fields the row and the panel read.

export const added = {
  id: "m-3",
  name: "Manual Person",
  email: "manual@example.com",
  accountAccess: "temporary",
  canOrganizerEditAvailability: true,
  invitationStatus: "not_sent",
  version: 1,
};

export const addedRow = participant({
  id: "p-3",
  memberId: "m-3",
  name: "Manual Person",
  email: "manual@example.com",
  group: "",
  groups: [],
  invitationStatus: "not_sent",
  version: 1,
});

export async function openAdd() {
  fireEvent.click(
    (await screen.findAllByRole("button", { name: "+ Add person" }))[0],
  );
  return screen.findByRole("dialog", { name: "Add a person" });
}

export function fillAdd(dialog) {
  fireEvent.change(within(dialog).getByLabelText(/^Full name/), {
    target: { value: "Manual Person" },
  });
  fireEvent.change(within(dialog).getByLabelText(/^Email/), {
    target: { value: "manual@example.com" },
  });
}
