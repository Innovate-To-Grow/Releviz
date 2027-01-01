/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/roster-import/support/api-mocks";

import "@testing-library/jest-dom";

import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  cancelRosterImport,
  configureRosterImport,
  createRosterImport,
  fetchRosterImportRows,
} from "@/lib/api/roster";
import {
  resetWizard,
  renderWizard,
  pasteAndContinue,
  reachReview,
  PASTE,
} from "@/__tests__/components/roster-import/support/wizard";
import {
  importRecord,
  httpError,
  rowsResponse,
  importRow,
} from "@/__tests__/components/roster-import/support/records";

beforeEach(resetWizard);

test("asks before discarding a live preview, cancels it, and closes at once when there is nothing to lose", async () => {
  const record = importRecord({ id: "import-10" });
  createRosterImport.mockResolvedValue({ import: record });
  cancelRosterImport
    .mockRejectedValueOnce(new Error("cancel failed"))
    .mockRejectedValueOnce(httpError("gone", 410));
  const onClose = jest.fn();
  renderWizard({ onClose });

  // Nothing created yet: Escape closes without a question.
  fireEvent.keyDown(document, { key: "Escape" });
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(cancelRosterImport).not.toHaveBeenCalled();

  await pasteAndContinue();
  await screen.findByRole("button", { name: "Preview rows" });
  await userEvent.click(screen.getByRole("button", { name: "Close dialog" }));
  expect(
    screen.getByRole("dialog", { name: "Discard this import?" }),
  ).toBeInTheDocument();
  expect(onClose).toHaveBeenCalledTimes(1);

  // Escape only withdraws the question; the sheet stays.
  fireEvent.keyDown(document, { key: "Escape" });
  expect(
    screen.queryByRole("dialog", { name: "Discard this import?" }),
  ).not.toBeInTheDocument();
  expect(
    screen.getByRole("dialog", { name: "Import participants" }),
  ).toBeInTheDocument();
  expect(onClose).toHaveBeenCalledTimes(1);

  // A cancel that fails for a real reason keeps the sheet open and says why.
  fireEvent.mouseDown(document.querySelector(".app-modal-backdrop"));
  await userEvent.click(
    within(
      screen.getByRole("dialog", { name: "Discard this import?" }),
    ).getByRole("button", { name: "Discard import" }),
  );
  expect(await screen.findByRole("alert")).toHaveTextContent("cancel failed");
  expect(
    screen.queryByRole("dialog", { name: "Discard this import?" }),
  ).not.toBeInTheDocument();
  expect(onClose).toHaveBeenCalledTimes(1);

  // A preview that is already gone needs no cancelling: the sheet closes.
  await userEvent.click(screen.getByRole("button", { name: "Close dialog" }));
  await userEvent.click(
    within(
      screen.getByRole("dialog", { name: "Discard this import?" }),
    ).getByRole("button", { name: "Discard import" }),
  );
  await waitFor(() => expect(onClose).toHaveBeenCalledTimes(2));
  expect(cancelRosterImport).toHaveBeenCalledTimes(2);
  expect(cancelRosterImport).toHaveBeenLastCalledWith(
    "IMPORT1",
    "import-10",
    "token",
  );
});

test("offers Start again when the preview expired and keeps the pasted rows", async () => {
  const record = importRecord({ id: "import-11" });
  createRosterImport.mockResolvedValue({ import: record });
  configureRosterImport
    .mockResolvedValueOnce({ import: record })
    .mockRejectedValueOnce(httpError("This import preview has expired.", 410));
  fetchRosterImportRows.mockResolvedValue(rowsResponse(record, [importRow()]));
  const onClose = jest.fn();
  renderWizard({ onClose });
  await reachReview();

  const name = screen.getByLabelText("Name for row 2");
  fireEvent.change(name, { target: { value: "Grace" } });
  fireEvent.blur(name);
  const alert = await screen.findByRole("alert");
  expect(alert).toHaveTextContent("This import expired after 24 hours.");
  expect(
    screen.getByRole("button", { name: "Import 1 person" }),
  ).toBeDisabled();

  await userEvent.click(
    within(alert).getByRole("button", { name: "Start again" }),
  );
  expect(
    screen.getByRole("tab", { name: "Paste from a spreadsheet" }),
  ).toHaveAttribute("aria-selected", "true");
  expect(screen.getByLabelText("Pasted participant rows")).toHaveValue(PASTE);
  expect(screen.queryByRole("alert")).not.toBeInTheDocument();

  // Nothing is live any more, so closing needs no confirmation.
  await userEvent.click(screen.getByRole("button", { name: "Close dialog" }));
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(cancelRosterImport).not.toHaveBeenCalled();
});
