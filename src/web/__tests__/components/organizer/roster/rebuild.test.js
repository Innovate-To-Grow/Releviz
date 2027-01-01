/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/organizer/support/workspace-mocks";

import "@testing-library/jest-dom";

import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { commitRosterImport } from "@/lib/api/roster";
import { resetServer } from "@/__tests__/components/organizer/support/server";
import {
  mockRosterImportPreview,
  openPastedRosterPreview,
} from "@/__tests__/components/organizer/support/import";
import { event } from "@/__tests__/components/organizer/support/event";
import { renderView } from "@/__tests__/components/organizer/support/workspace";

describe("scaled organizer workspace", () => {
  beforeEach(resetServer);

  test("requires the exact event code before a destructive roster rebuild", async () => {
    mockRosterImportPreview();
    const rebuiltEvent = {
      ...event,
      status: "active",
      version: event.version + 1,
    };
    commitRosterImport.mockResolvedValue({
      event: rebuiltEvent,
      receipt: {
        mode: "rebuild",
        importedCount: 1,
        createdCount: 1,
        updatedCount: 0,
        resultsRevision: 4,
      },
    });
    const { setEvent } = renderView();
    await screen.findByText("Ada Faculty");
    await openPastedRosterPreview();
    await userEvent.click(
      screen.getByRole("radio", { name: /Replace the whole list/ }),
    );

    const rebuildButton = screen.getByRole("button", {
      name: "Replace the list with 1 person",
    });
    expect(screen.getByRole("note")).toHaveTextContent(
      "Rebuilding clears schedules, invitations, and pending delivery. Everyone starts as Not invited and gets no reminders until you send invitations, which you can review once the import is done.",
    );
    expect(rebuildButton).toBeDisabled();
    await userEvent.type(
      screen.getByLabelText("Rebuild confirmation code"),
      "BIG100",
    );
    expect(rebuildButton).toBeDisabled();
    await userEvent.type(
      screen.getByLabelText("Rebuild confirmation code"),
      "0",
    );
    expect(rebuildButton).toBeEnabled();
    await userEvent.click(rebuildButton);

    await waitFor(() =>
      expect(commitRosterImport).toHaveBeenCalledWith(
        event.code,
        "import-1",
        {
          mode: "rebuild",
          confirmationCode: event.code,
          idempotencyKey: "request-key",
          sendInvitations: false,
        },
        "token",
      ),
    );
    expect(setEvent).toHaveBeenCalledWith(rebuiltEvent);
    expect(
      await screen.findByText(
        "Imported 1 people: 1 added, 0 updated. No invitations were sent.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByLabelText("Event delivery progress"),
    ).not.toBeInTheDocument();
  });
});
