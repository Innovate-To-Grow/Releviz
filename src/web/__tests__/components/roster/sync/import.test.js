/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/roster/support/roster-mocks";

import "@testing-library/jest-dom";

import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { fetchRoster, sendRosterInvitations } from "@/lib/api/roster";
import {
  resetPanel,
  renderPanel,
  findToast,
} from "@/__tests__/components/roster/support/panel";
import { invitationEmail } from "@/__tests__/components/roster/support/email";

beforeEach(resetPanel);

describe("RosterPanel import", () => {
  test("keeps the sheet open after a commit and toasts its outcome once closed", async () => {
    const onDeliveryRequestChange = jest.fn();
    const onResultsInvalidated = jest.fn();
    const setEvent = jest.fn();
    await renderPanel({
      onDeliveryRequestChange,
      onResultsInvalidated,
      setEvent,
    });
    fireEvent.click(await screen.findByLabelText("Select Temp Person"));
    fireEvent.click(screen.getByRole("button", { name: "Import" }));
    fireEvent.click(
      await screen.findByRole("button", { name: "Commit import" }),
    );
    await waitFor(() => expect(fetchRoster).toHaveBeenCalledTimes(2));
    expect(screen.getByTestId("import-wizard")).toBeInTheDocument();
    expect(onDeliveryRequestChange).toHaveBeenCalledWith(
      expect.objectContaining({ id: "import-delivery" }),
    );
    expect(setEvent).toHaveBeenCalledWith(
      expect.objectContaining({ version: 9 }),
    );
    expect(onResultsInvalidated).toHaveBeenCalled();
    expect(
      screen.getByRole("region", { name: "Selected people" }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close import" }));
    expect(
      await findToast(
        "Imported 2 people: 2 added, 0 updated. 1 invitation queued.",
      ),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Import" }));
    fireEvent.click(
      await screen.findByRole("button", { name: "Commit rebuild" }),
    );
    expect(
      screen.queryByRole("region", { name: "Selected people" }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close import" }));
    expect(
      await findToast(
        "Imported 1 people: 1 added, 0 updated. No invitations were sent.",
      ),
    ).toBeInTheDocument();
  });

  test("hands the people an import added to the invitation review", async () => {
    sendRosterInvitations.mockResolvedValue({
      requestedCount: 2,
      willSend: 2,
      skipped: {},
      email: invitationEmail("Temp Person <temp@example.com>"),
      sample: { name: "Temp Person", email: "temp@example.com" },
    });
    await renderPanel();
    fireEvent.click(await screen.findByRole("button", { name: "Import" }));
    fireEvent.click(
      await screen.findByRole("button", { name: "Commit rebuild" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Review invitations" }));
    // The sheet is gone, its outcome is told, and the review is open.
    expect(screen.queryByTestId("import-wizard")).not.toBeInTheDocument();
    expect(
      await findToast(
        "Imported 1 people: 1 added, 0 updated. No invitations were sent.",
      ),
    ).toBeInTheDocument();
    const dialog = await screen.findByRole("dialog", {
      name: "Send invitations",
    });
    expect(
      await within(dialog).findByText("2 will get an invitation now"),
    ).toBeInTheDocument();
    expect(sendRosterInvitations).toHaveBeenCalledWith(
      "ROSTER1",
      { participantIds: ["p-1", "p-2"], preview: true, resend: false },
      "token",
    );
  });
});
