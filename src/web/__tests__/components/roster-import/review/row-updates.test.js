/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/roster-import/support/api-mocks";

import "@testing-library/jest-dom";

import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { configureRosterImport } from "@/lib/api/roster";
import {
  resetWizard,
  renderWizard,
  reachReview,
  reviewRow,
} from "@/__tests__/components/roster-import/support/wizard";
import {
  mockMixedPreview,
  checkPreviewFilters,
} from "@/__tests__/components/roster-import/support/preview";

beforeEach(resetWizard);

test("summarizes the review, filters with Show, selects the page, saves edits, and labels each row", async () => {
  const rows = mockMixedPreview();
  renderWizard();
  await reachReview();

  expect(
    screen.getByText(
      "2 ready · 1 needs fixing · 1 duplicate merged · 1 skipped",
    ),
  ).toBeInTheDocument();
  expect(
    screen.getByRole("dialog", { name: "Import participants" }),
  ).toHaveAccessibleDescription(
    "Review validation issues before changing the event's participants.",
  );
  expect(
    screen.getByRole("columnheader", { name: "Count" }),
  ).toBeInTheDocument();
  expect(reviewRow(2)).toHaveTextContent("Ready, merged with row 6");
  expect(reviewRow(3)).toHaveTextContent("Needs fixing: Email is invalid.");
  expect(reviewRow(3)).not.toHaveTextContent("Second problem.");
  expect(reviewRow(4)).toHaveTextContent("Skipped");
  expect(reviewRow(4)).toHaveClass("opacity-50");
  expect(reviewRow(5)).toHaveTextContent("Ready");
  expect(
    within(reviewRow(5)).getByText("No email: you enter their schedule"),
  ).toBeInTheDocument();
  expect(reviewRow(6)).toHaveTextContent("Merged into row 2");
  expect(reviewRow(6)).toHaveClass("opacity-50");

  // A row that needs fixing blocks the import, and the footer says so.
  expect(
    screen.getByRole("button", { name: "Import 2 people" }),
  ).toBeDisabled();
  expect(
    screen.getByText("Fix or skip 1 row to continue."),
  ).toBeInTheDocument();

  // The header checkbox reflects a partly selected page and selects it all
  // in one request.
  const useAll = screen.getByLabelText("Use every row on this page");
  expect(useAll).not.toBeChecked();
  expect(useAll.indeterminate).toBe(true);
  await userEvent.click(useAll);
  await waitFor(() =>
    expect(configureRosterImport).toHaveBeenLastCalledWith(
      "IMPORT1",
      "import-3",
      { rowUpdates: rows.map((row) => ({ id: row.id, selected: true })) },
      "token",
    ),
  );
  await waitFor(() => expect(useAll).toBeEnabled());

  // Cells save on blur, numbers as numbers; unchanged values are not sent.
  const name = screen.getByLabelText("Name for row 2");
  fireEvent.change(name, { target: { value: "Ada Lovelace" } });
  fireEvent.blur(name);
  await waitFor(() =>
    expect(configureRosterImport).toHaveBeenLastCalledWith(
      "IMPORT1",
      "import-3",
      { rowUpdates: [{ id: "row-1", name: "Ada Lovelace" }] },
      "token",
    ),
  );
  await waitFor(() => expect(name).toBeEnabled());
  const weight = screen.getByLabelText("Weight for row 2");
  fireEvent.change(weight, { target: { value: "0.5" } });
  fireEvent.blur(weight);
  await waitFor(() =>
    expect(configureRosterImport).toHaveBeenLastCalledWith(
      "IMPORT1",
      "import-3",
      { rowUpdates: [{ id: "row-1", weight: 0.5 }] },
      "token",
    ),
  );
  await waitFor(() => expect(weight).toBeEnabled());
  const calls = configureRosterImport.mock.calls.length;
  const group = screen.getByLabelText("Group for row 2");
  fireEvent.change(group, { target: { value: "Design" } });
  fireEvent.blur(group);
  expect(configureRosterImport.mock.calls.length).toBe(calls);
  await userEvent.click(screen.getByLabelText("Included for row 2"));
  await waitFor(() =>
    expect(configureRosterImport).toHaveBeenLastCalledWith(
      "IMPORT1",
      "import-3",
      { rowUpdates: [{ id: "row-1", included: false }] },
      "token",
    ),
  );
  await waitFor(() => expect(screen.getByLabelText("Show")).toBeEnabled());
  await userEvent.click(screen.getByLabelText("Select row 4"));
  await waitFor(() =>
    expect(configureRosterImport).toHaveBeenLastCalledWith(
      "IMPORT1",
      "import-3",
      { rowUpdates: [{ id: "row-3", selected: true }] },
      "token",
    ),
  );
  await waitFor(() => expect(screen.getByLabelText("Show")).toBeEnabled());

  await checkPreviewFilters();
});
