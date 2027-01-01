import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import RosterImportWizard from "@/components/schedule/RosterImportWizard";
import {
  event,
  getToken,
} from "@/__tests__/components/roster-import/support/records";

export function renderWizard(props = {}) {
  return render(
    <RosterImportWizard
      event={event}
      getToken={getToken}
      onCommitted={jest.fn()}
      onClose={jest.fn()}
      {...props}
    />,
  );
}

export const PASTE = "name\temail\nAda\tada@example.com";

export async function pasteAndContinue(text = PASTE) {
  await userEvent.click(
    screen.getByRole("tab", { name: "Paste from a spreadsheet" }),
  );
  fireEvent.change(screen.getByLabelText("Pasted participant rows"), {
    target: { value: text },
  });
  await userEvent.click(screen.getByRole("button", { name: "Continue" }));
}

export async function reachReview(text = PASTE) {
  await pasteAndContinue(text);
  await userEvent.click(
    await screen.findByRole("button", { name: "Preview rows" }),
  );
  await screen.findByRole("region", { name: "Imported rows awaiting review" });
}

// The Columns step has one row per field; its <th scope="row"> names it.

export function fieldRow(label) {
  return screen.getByRole("rowheader", { name: label }).closest("tr");
}

export function reviewRow(rowNumber) {
  return screen.getByLabelText(`Name for row ${rowNumber}`).closest("tr");
}

export function isBefore(node, other) {
  return Boolean(
    node.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING,
  );
}

export const resetWizard = () => {
  jest.resetAllMocks();
  getToken.mockResolvedValue("token");
  Object.defineProperty(globalThis, "crypto", {
    configurable: true,
    value: { randomUUID: jest.fn().mockReturnValue("import-key") },
  });
};
