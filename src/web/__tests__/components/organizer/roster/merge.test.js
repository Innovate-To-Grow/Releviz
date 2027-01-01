/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/organizer/support/workspace-mocks";

import "@testing-library/jest-dom";

import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  commitRosterImport,
  configureRosterImport,
  sendRosterInvitations,
} from "@/lib/api/roster";
import { resetServer } from "@/__tests__/components/organizer/support/server";
import {
  mockRosterImportPreview,
  openPastedRosterPreview,
} from "@/__tests__/components/organizer/support/import";
import { renderView } from "@/__tests__/components/organizer/support/workspace";
import { event } from "@/__tests__/components/organizer/support/event";

describe("scaled organizer workspace", () => {
  beforeEach(resetServer);

  test("pastes, maps, previews, and merges a roster import, then reviews its invitations", async () => {
    mockRosterImportPreview();
    commitRosterImport.mockResolvedValue({
      autoInvitedCount: 0,
      deliveryRequest: null,
      receipt: {
        mode: "merge",
        importedCount: 1,
        createdCount: 1,
        updatedCount: 0,
        resultsRevision: 4,
      },
      addedParticipantIds: ["roster-9"],
      importedParticipantIds: ["roster-9"],
    });
    renderView();
    await screen.findByText("Ada Faculty");
    await openPastedRosterPreview();
    expect(configureRosterImport).toHaveBeenCalledWith(
      event.code,
      "import-1",
      expect.objectContaining({ columnMapping: { name: "0", email: "1" } }),
      "token",
    );
    // The import itself never emails anyone.
    expect(
      screen.queryByLabelText(
        "Email invitations to the people this import adds",
      ),
    ).not.toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: "Import 1 person" }),
    );

    await waitFor(() =>
      expect(commitRosterImport).toHaveBeenCalledWith(
        event.code,
        "import-1",
        {
          mode: "merge",
          idempotencyKey: "request-key",
          sendInvitations: false,
        },
        "token",
      ),
    );
    // The sheet stays open on its Done step; its review hands the people
    // it added to the invitation dialog and reports the import's outcome.
    await userEvent.click(
      await screen.findByRole("button", {
        name: "Review and send invitations (1)…",
      }),
    );
    expect(
      screen.queryByRole("dialog", { name: "Import participants" }),
    ).not.toBeInTheDocument();
    expect(
      (
        await screen.findByText(
          "Imported 1 people: 1 added, 0 updated. No invitations were sent.",
        )
      ).closest("[role]"),
    ).toHaveAttribute("role", "status");
    const review = await screen.findByRole("dialog", {
      name: "Send invitations",
    });
    expect(sendRosterInvitations).toHaveBeenCalledWith(
      event.code,
      { participantIds: ["roster-9"], preview: true, resend: false },
      "token",
    );
    await within(review).findByText("1 will get an invitation now");
    await userEvent.click(
      within(review).getByRole("button", { name: "Continue" }),
    );
    await userEvent.click(
      within(review).getByRole("button", { name: "Send 1 invitation" }),
    );
    expect(
      await screen.findByLabelText("Event delivery progress"),
    ).toHaveTextContent("1 queued");
  });
});
