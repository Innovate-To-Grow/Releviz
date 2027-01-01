/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/roster-import/support/api-mocks";

import "@testing-library/jest-dom";

import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createRosterImport } from "@/lib/api/roster";
import {
  resetWizard,
  renderWizard,
  isBefore,
} from "@/__tests__/components/roster-import/support/wizard";

beforeEach(resetWizard);

test("opens as a dialog on the Source step and checks the file before creating a preview", async () => {
  renderWizard();
  const dialog = screen.getByRole("dialog", { name: "Import participants" });
  expect(dialog).toHaveAttribute("aria-modal", "true");
  expect(dialog).toHaveAccessibleDescription(
    "Upload a CSV/XLSX file or paste cells from a spreadsheet.",
  );
  expect(screen.getByRole("list", { name: "Import steps" })).toHaveTextContent(
    "SourceColumnsReviewDone",
  );
  expect(screen.getByRole("tab", { name: "Upload a file" })).toHaveFocus();
  const input = screen.getByLabelText("CSV or XLSX file");
  expect(input).toHaveAccessibleDescription(
    "Up to 5 MiB. Formulas in the columns you import are rejected.",
  );

  await userEvent.click(screen.getByRole("button", { name: "Continue" }));
  const alert = screen.getByRole("alert");
  expect(alert).toHaveTextContent("Choose a .csv or .xlsx file first.");
  // Errors sit at the top of the step, above its controls.
  expect(
    isBefore(alert, screen.getByRole("tablist", { name: "Import source" })),
  ).toBe(true);

  fireEvent.change(input, {
    target: { files: [new File(["legacy"], "people.xls")] },
  });
  await userEvent.click(screen.getByRole("button", { name: "Continue" }));
  expect(screen.getByRole("alert")).toHaveTextContent("Only .csv and .xlsx");

  fireEvent.change(input, {
    target: {
      files: [new File([new Uint8Array(5 * 1024 * 1024 + 1)], "people.xlsx")],
    },
  });
  await userEvent.click(screen.getByRole("button", { name: "Continue" }));
  expect(screen.getByRole("alert")).toHaveTextContent("5 MiB or smaller");
  expect(createRosterImport).not.toHaveBeenCalled();
});

test("moves between sources with the keyboard and refuses an empty paste", async () => {
  renderWizard();
  const fileTab = screen.getByRole("tab", { name: "Upload a file" });
  const pasteTab = screen.getByRole("tab", {
    name: "Paste from a spreadsheet",
  });
  fireEvent.keyDown(fileTab, { key: "ArrowRight" });
  expect(pasteTab).toHaveAttribute("aria-selected", "true");
  expect(pasteTab).toHaveFocus();
  fireEvent.keyDown(pasteTab, { key: "ArrowLeft" });
  expect(fileTab).toHaveAttribute("aria-selected", "true");
  fireEvent.keyDown(fileTab, { key: "End" });
  expect(pasteTab).toHaveAttribute("aria-selected", "true");
  fireEvent.keyDown(pasteTab, { key: "Home" });
  expect(fileTab).toHaveAttribute("aria-selected", "true");
  fireEvent.keyDown(fileTab, { key: "Tab" });
  expect(fileTab).toHaveAttribute("aria-selected", "true");
  fireEvent.keyDown(fileTab, { key: "ArrowDown" });
  expect(pasteTab).toHaveAttribute("aria-selected", "true");

  fireEvent.change(screen.getByLabelText("Pasted participant rows"), {
    target: { value: "  \n" },
  });
  await userEvent.click(screen.getByRole("button", { name: "Continue" }));
  expect(screen.getByRole("alert")).toHaveTextContent(
    "Paste rows copied from Google Sheets or Excel first.",
  );
  expect(createRosterImport).not.toHaveBeenCalled();
});
