/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/organizer/support/workspace-mocks";

import "@testing-library/jest-dom";

import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { fetchRoster } from "@/lib/api/roster";
import { resetServer } from "@/__tests__/components/organizer/support/server";
import { event } from "@/__tests__/components/organizer/support/event";
import { renderView } from "@/__tests__/components/organizer/support/workspace";

describe("scaled organizer workspace", () => {
  beforeEach(resetServer);

  test("jumps from the delivery card to the people whose invitation failed", async () => {
    window.sessionStorage.setItem(
      `releviz.delivery-request.${event.code}`,
      JSON.stringify({
        id: "stored-delivery",
        operation: "invitation",
        delivery: { total: 2, sent: 1, permanentFailure: 1 },
      }),
    );
    renderView();
    await screen.findByText("Ada Faculty");
    const card = await screen.findByLabelText("Event delivery progress");
    await userEvent.click(
      within(card).getByRole("button", { name: "Show failed" }),
    );
    await waitFor(() =>
      expect(fetchRoster).toHaveBeenLastCalledWith(
        event.code,
        expect.objectContaining({ invitationStatus: "failed", page: 1 }),
        "token",
      ),
    );
    expect(
      screen.getByRole("button", {
        name: "Remove filter Response: Invite failed",
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Participants" })).toHaveFocus();
  });
});
