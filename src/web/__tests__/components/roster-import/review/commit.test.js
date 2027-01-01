/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/roster-import/support/api-mocks";

import "@testing-library/jest-dom";

import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  cancelRosterImport,
  commitRosterImport,
  configureRosterImport,
  createRosterImport,
  fetchRosterImportRows,
} from "@/lib/api/roster";
import {
  resetWizard,
  renderWizard,
  reachReview,
} from "@/__tests__/components/roster-import/support/wizard";
import {
  importRecord,
  rowsResponse,
  importRow,
} from "@/__tests__/components/roster-import/support/records";

beforeEach(resetWizard);

test("labels the commit by mode and count, guards a rebuild with the event code, and stays open on Done", async () => {
  const record = importRecord({
    id: "import-5",
    summary: {
      total: 2,
      selected: 2,
      valid: 2,
      invalid: 0,
      conflicts: 0,
      ready: 2,
      needsFix: 0,
      mergedDuplicates: 0,
      skipped: 0,
    },
  });
  const response = {
    receipt: {
      mode: "rebuild",
      importedCount: 2,
      createdCount: 2,
      updatedCount: 0,
    },
    autoInvitedCount: 0,
    event: { code: "IMPORT1", status: "active" },
    deliveryRequest: null,
    // A rebuild re-adds everyone, so every emailable row is up for review.
    addedParticipantIds: ["41"],
    importedParticipantIds: ["41", "43"],
  };
  createRosterImport.mockResolvedValue({ import: record });
  configureRosterImport.mockResolvedValue({ import: record });
  fetchRosterImportRows.mockResolvedValue(
    rowsResponse(record, [
      importRow(),
      importRow({
        id: "row-2",
        rowNumber: 3,
        name: "Guest",
        email: "",
        organizerManaged: true,
      }),
    ]),
  );
  commitRosterImport.mockResolvedValue(response);
  const onCommitted = jest.fn();
  const onClose = jest.fn();
  const onSendInvitations = jest.fn();
  renderWizard({ onCommitted, onClose, onSendInvitations });
  await reachReview("name\temail\nAda\tada@example.com\nGuest\t");

  // Nobody is emailed from the import itself any more.
  expect(screen.getByRole("button", { name: "Import 2 people" })).toBeEnabled();
  expect(screen.queryByRole("note")).not.toBeInTheDocument();
  expect(screen.queryByRole("checkbox", { name: /invitations/i })).toBeNull();

  await userEvent.click(screen.getByLabelText(/Replace the whole list/));
  const rebuild = screen.getByRole("button", {
    name: "Replace the list with 2 people",
  });
  expect(rebuild).toBeDisabled();
  expect(screen.getByRole("note")).toHaveTextContent(
    "Rebuilding clears schedules, invitations, and pending delivery. Everyone starts as Not invited and gets no reminders until you send invitations, which you can review once the import is done.",
  );
  const code = screen.getByLabelText("Rebuild confirmation code");
  fireEvent.change(code, { target: { value: "WRONG" } });
  expect(rebuild).toBeDisabled();
  fireEvent.change(code, { target: { value: " import1 " } });
  expect(rebuild).toBeEnabled();
  await userEvent.click(screen.getByLabelText(/Add and update people/));
  expect(screen.getByRole("button", { name: "Import 2 people" })).toBeEnabled();
  await userEvent.click(screen.getByLabelText(/Replace the whole list/));
  await userEvent.click(
    screen.getByRole("button", { name: "Replace the list with 2 people" }),
  );
  await waitFor(() =>
    expect(commitRosterImport).toHaveBeenCalledWith(
      "IMPORT1",
      "import-5",
      {
        mode: "rebuild",
        idempotencyKey: "import-key",
        sendInvitations: false,
        confirmationCode: " import1 ",
      },
      "token",
    ),
  );

  // Done: the sheet stays open with the result and what happens next.
  expect(await screen.findByRole("status")).toHaveTextContent(
    "Imported 2 people: 2 added, 0 updated. No invitations were sent.",
  );
  expect(screen.queryByText(/invitations? queued/)).not.toBeInTheDocument();
  expect(
    screen.getByRole("dialog", { name: "Import participants" }),
  ).toHaveAccessibleDescription(
    "The participant import was committed successfully.",
  );
  expect(onCommitted).toHaveBeenCalledWith({
    ...response,
    sendInvitations: false,
  });
  expect(onClose).not.toHaveBeenCalled();

  await userEvent.click(
    screen.getByRole("button", { name: "Back to participants" }),
  );
  expect(onClose).toHaveBeenCalledTimes(1);
  // A finished import closes without asking or cancelling anything.
  fireEvent.keyDown(document, { key: "Escape" });
  expect(onClose).toHaveBeenCalledTimes(2);
  expect(cancelRosterImport).not.toHaveBeenCalled();

  // A rebuild offers invitations for everyone it imported: the sheet closes
  // and the participant list reviews them.
  await userEvent.click(
    screen.getByRole("button", { name: "Review and send invitations (2)…" }),
  );
  expect(onClose).toHaveBeenCalledTimes(3);
  expect(onSendInvitations).toHaveBeenCalledWith(["41", "43"]);
  expect(onClose.mock.invocationCallOrder[2]).toBeLessThan(
    onSendInvitations.mock.invocationCallOrder[0],
  );

  // Import another list starts over with an empty paste.
  await userEvent.click(
    screen.getByRole("button", { name: "Import another list" }),
  );
  expect(
    screen.getByRole("tab", { name: "Paste from a spreadsheet" }),
  ).toHaveAttribute("aria-selected", "true");
  expect(screen.getByLabelText("Pasted participant rows")).toHaveValue("");
  expect(screen.getByText("Paste rows to see a preview.")).toBeInTheDocument();
});
