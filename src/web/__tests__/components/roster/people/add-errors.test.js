/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/roster/support/roster-mocks";

import "@testing-library/jest-dom";

import { fireEvent, waitFor, within } from "@testing-library/react";
import { createManagedParticipant } from "@/lib/api/participants";
import {
  resetPanel,
  renderPanel,
} from "@/__tests__/components/roster/support/panel";
import { event } from "@/__tests__/components/roster/support/people";
import { openAdd } from "@/__tests__/components/roster/support/add";

beforeEach(resetPanel);

describe("RosterPanel adds people", () => {
  test("reports add failures with the server's wording and closed events", async () => {
    const setEvent = jest.fn();
    createManagedParticipant
      .mockRejectedValueOnce(
        Object.assign(
          new Error(
            'That is one of your own addresses. Check "No email of their own".',
          ),
          { status: 409, errorCode: "organizer_own_email" },
        ),
      )
      .mockRejectedValueOnce(
        Object.assign(new Error("Closed"), {
          status: 409,
          errorCode: "event_not_active",
          event: { ...event, status: "closed" },
        }),
      )
      .mockRejectedValueOnce(new Error(""))
      .mockResolvedValueOnce({ participant: {} });
    await renderPanel({ setEvent });
    const dialog = await openAdd();
    const fill = () => {
      fireEvent.change(within(dialog).getByLabelText(/^Full name/), {
        target: { value: "Manual Person" },
      });
      fireEvent.change(within(dialog).getByLabelText(/^Email/), {
        target: { value: "manual@example.com" },
      });
    };
    fill();
    fireEvent.click(within(dialog).getByRole("button", { name: "Add" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "That is one of your own addresses.",
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Add" }));
    await waitFor(() =>
      expect(within(dialog).getByRole("alert")).toHaveTextContent(
        "This event is closed. Reactivate it before adding participants.",
      ),
    );
    expect(setEvent).toHaveBeenCalledWith(
      expect.objectContaining({ status: "closed" }),
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Add" }));
    await waitFor(() =>
      expect(within(dialog).getByRole("alert")).toHaveTextContent(
        "Unable to add this person.",
      ),
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Add" }));
    await waitFor(() =>
      expect(within(dialog).getByRole("alert")).toHaveTextContent(
        "The participant was added without an ID.",
      ),
    );
  });
});
