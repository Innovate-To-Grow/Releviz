/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/roster-import/support/api-mocks";

import "@testing-library/jest-dom";

import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  configureRosterImport,
  createRosterImport,
  fetchRosterImportRows,
} from "@/lib/api/roster";
import {
  resetWizard,
  renderWizard,
  pasteAndContinue,
  fieldRow,
} from "@/__tests__/components/roster-import/support/wizard";
import {
  importRecord,
  rowsResponse,
  importRow,
} from "@/__tests__/components/roster-import/support/records";

beforeEach(resetWizard);

test("keeps one column per field, shows the default group only without a column, and validates before previewing", async () => {
  const record = importRecord({
    headers: ["Full Name", "E-mail", "Team", "Mobile", "Weight", "Included"],
    columnMapping: {
      name: 0,
      email: 1,
      group: 2,
      phone: 3,
      weight: 4,
      included: 5,
    },
    sampleRow: ["Ada", "ada@example.com", "Design", "", "1", "yes"],
  });
  createRosterImport.mockResolvedValue({ import: record });
  configureRosterImport.mockResolvedValue({ import: record });
  fetchRosterImportRows.mockResolvedValue(rowsResponse(record, [importRow()]));
  renderWizard();
  await pasteAndContinue(
    "Full Name\tE-mail\tTeam\tMobile\tWeight\tIncluded\nAda\tada@example.com\tDesign\t\t1\tyes",
  );

  const phone = await screen.findByRole("combobox", {
    name: "Column for Phone",
  });
  expect(fieldRow("Phone")).toHaveTextContent("(empty)");
  expect(fieldRow("Included")).toHaveTextContent("yes");
  expect(
    within(phone)
      .getAllByRole("option")
      .map((option) => option.textContent),
  ).toEqual([
    "No column",
    "Full Name",
    "E-mail",
    "Team",
    "Mobile",
    "Weight",
    "Included",
  ]);

  // Taking Name's column for Phone clears it from Name.
  await userEvent.selectOptions(phone, "0");
  const name = screen.getByRole("combobox", { name: "Column for Name" });
  expect(name).toHaveValue("");
  await userEvent.click(screen.getByRole("button", { name: "Preview rows" }));
  expect(screen.getByRole("alert")).toHaveTextContent(
    "Map both the name and email columns.",
  );
  await userEvent.selectOptions(name, "0");
  expect(phone).toHaveValue("");

  // The default group appears only when no column feeds Group.
  expect(screen.queryByLabelText("Default group")).not.toBeInTheDocument();
  await userEvent.selectOptions(
    screen.getByRole("combobox", { name: "Column for Group" }),
    "",
  );
  const defaultGroup = screen.getByLabelText("Default group");
  expect(defaultGroup).toHaveAttribute("placeholder", "Everyone goes into…");
  expect(defaultGroup).toHaveAccessibleDescription(
    "Blank = no group. ALL = every group. Separate several names with ; or ,",
  );
  fireEvent.change(defaultGroup, { target: { value: "Guests" } });

  const weight = screen.getByLabelText("Default weight");
  fireEvent.change(weight, { target: { value: "" } });
  await userEvent.click(screen.getByRole("button", { name: "Preview rows" }));
  expect(screen.getByRole("alert")).toHaveTextContent(
    "Enter a weight between 0 and 1.",
  );
  fireEvent.change(weight, { target: { value: "1.5" } });
  await userEvent.click(screen.getByRole("button", { name: "Preview rows" }));
  expect(screen.getByRole("alert")).toHaveTextContent(
    "Enter a weight between 0 and 1.",
  );
  expect(configureRosterImport).not.toHaveBeenCalled();

  fireEvent.change(weight, { target: { value: "0.5" } });
  await userEvent.click(screen.getByLabelText("Counted in results"));
  await userEvent.click(screen.getByRole("button", { name: "Preview rows" }));
  await waitFor(() =>
    expect(configureRosterImport).toHaveBeenCalledWith(
      "IMPORT1",
      "import-1",
      {
        columnMapping: { name: "0", email: "1", weight: "4", included: "5" },
        defaults: { group: "Guests", weight: 0.5, included: false },
      },
      "token",
    ),
  );
  expect(
    await screen.findByRole("region", {
      name: "Imported rows awaiting review",
    }),
  ).toBeInTheDocument();
});
