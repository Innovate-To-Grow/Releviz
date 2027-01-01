/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/roster-import/support/api-mocks";

import "@testing-library/jest-dom";

import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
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

test("a merge offers invitations for the people it added, not everyone it imported", async () => {
  const record = importRecord({ id: "import-6" });
  createRosterImport.mockResolvedValue({ import: record });
  configureRosterImport.mockResolvedValue({ import: record });
  fetchRosterImportRows.mockResolvedValue(rowsResponse(record, [importRow()]));
  commitRosterImport.mockResolvedValue({
    receipt: {
      mode: "merge",
      importedCount: 2,
      createdCount: 1,
      updatedCount: 1,
    },
    autoInvitedCount: 0,
    deliveryRequest: null,
    addedParticipantIds: ["52"],
    importedParticipantIds: ["51", "52"],
  });
  const onClose = jest.fn();
  const onSendInvitations = jest.fn();
  renderWizard({ onClose, onSendInvitations });
  await reachReview();
  await userEvent.click(
    screen.getByRole("button", { name: "Import 1 person" }),
  );
  expect(await screen.findByRole("status")).toHaveTextContent(
    "Imported 2 people: 1 added, 1 updated. No invitations were sent.",
  );
  const review = screen.getByRole("button", {
    name: "Review and send invitations (1)…",
  });
  // The review is the way forward; going back to the list is secondary.
  expect(review).toHaveClass("btn-primary");
  expect(
    screen.getByRole("button", { name: "Back to participants" }),
  ).not.toHaveClass("btn-primary");
  await userEvent.click(review);
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(onSendInvitations).toHaveBeenCalledWith(["52"]);
});

test("skips the invitation review when the import added nobody to invite", async () => {
  const record = importRecord({ id: "import-7" });
  createRosterImport.mockResolvedValue({ import: record });
  configureRosterImport.mockResolvedValue({ import: record });
  fetchRosterImportRows.mockResolvedValue(rowsResponse(record, [importRow()]));
  commitRosterImport.mockResolvedValue({
    receipt: {
      mode: "merge",
      importedCount: 1,
      createdCount: 1,
      updatedCount: 0,
    },
    autoInvitedCount: 0,
    deliveryRequest: null,
  });
  renderWizard();
  await reachReview();
  await userEvent.click(
    screen.getByRole("button", { name: "Import 1 person" }),
  );
  expect(await screen.findByRole("status")).toHaveTextContent(
    "Imported 1 people: 1 added, 0 updated. No invitations were sent.",
  );
  expect(
    screen.queryByRole("button", { name: /^Review and send invitations/ }),
  ).not.toBeInTheDocument();
  expect(
    screen.getByRole("button", { name: "Back to participants" }),
  ).toHaveClass("btn-primary");
  expect(screen.queryByText(/no email of their own/)).not.toBeInTheDocument();
  expect(commitRosterImport).toHaveBeenCalledWith(
    "IMPORT1",
    "import-7",
    { mode: "merge", idempotencyKey: "import-key", sendInvitations: false },
    "token",
  );
});
