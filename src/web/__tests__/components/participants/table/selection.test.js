/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { screen } from "@testing-library/react";
import {
  people,
  renderTable,
  pageBox,
  person,
} from "@/__tests__/components/participants/table/table-fixtures";
import userEvent from "@testing-library/user-event";
describe("ParticipantTable", () => {
  test("renders the shell, caption, headers and one row per person", () => {
    renderTable();
    expect(
      screen.getByRole("region", { name: "Participant table" }),
    ).toHaveAttribute("tabindex", "0");
    expect(screen.getByText("Participants")).toHaveClass("visually-hidden");
    expect(
      screen.getAllByRole("columnheader").map((cell) => cell.textContent),
    ).toEqual(["", "Name", "Groups", "Response", "Actions"]);
    expect(
      screen.queryByRole("columnheader", { name: "Invitation" }),
    ).toBeNull();
    expect(screen.getByRole("columnheader", { name: "Response" })).toHaveClass(
      "participants-table__response",
    );
    expect(
      document.querySelector(".participants-table__invitation"),
    ).toBeNull();
    expect(
      screen.getAllByRole("checkbox", { name: /^Select Person/ }),
    ).toHaveLength(3);
    expect(pageBox()).not.toBeChecked();
    expect(pageBox().indeterminate).toBe(false);
  });

  test("the page checkbox reflects a partial and a full selection", async () => {
    const user = userEvent.setup();
    const handlers = renderTable({ selectedIds: new Set(["1"]) });
    expect(pageBox().indeterminate).toBe(true);
    expect(pageBox()).not.toBeChecked();
    await user.click(pageBox());
    expect(handlers.onTogglePage).toHaveBeenCalledWith(true);
    expect(screen.queryByText(/on this page are selected/)).toBeNull();
  });

  test("offers to extend a full-page selection to everyone matching", async () => {
    const user = userEvent.setup();
    const handlers = renderTable({
      selectedIds: new Set(["1", "2", "3"]),
      total: 12,
    });
    expect(pageBox()).toBeChecked();
    expect(pageBox().indeterminate).toBe(false);
    expect(screen.getByRole("status")).toHaveTextContent(
      "All 3 people on this page are selected.",
    );
    await user.click(
      screen.getByRole("button", { name: "Select all 12 matching" }),
    );
    expect(handlers.onSelectAllMatching).toHaveBeenCalledTimes(1);
    await user.click(pageBox());
    expect(handlers.onTogglePage).toHaveBeenCalledWith(false);
  });

  test("no helper when the page already holds everyone", () => {
    renderTable({ selectedIds: new Set(["1", "2", "3"]), total: 3 });
    expect(screen.queryByRole("status")).toBeNull();
  });

  test("names the whole filtered set in select-all mode", () => {
    renderTable({
      selectedIds: new Set(["1", "2", "3"]),
      selectAllMode: true,
      total: 40,
    });
    expect(screen.getByRole("status")).toHaveTextContent(
      "Everyone matching the filter is selected (40).",
    );
    expect(screen.queryByRole("button", { name: /Select all/ })).toBeNull();
  });

  test("uses the singular for a one-person page", () => {
    renderTable({
      participants: [person(9)],
      selectedIds: new Set(["9"]),
      total: 5,
    });
    expect(screen.getByRole("status")).toHaveTextContent(
      "All 1 person on this page are selected.",
    );
  });

  test("passes conflicts, selection and handlers down to rows", async () => {
    const user = userEvent.setup();
    const handlers = renderTable({
      selectedIds: new Set(["2"]),
      conflicts: { 2: { message: "Person 2 changed elsewhere." } },
    });
    const rows = screen.getAllByRole("row");
    expect(
      rows.find((row) => row.textContent.includes("changed elsewhere")),
    ).toHaveClass("participants-row__notice");
    expect(
      screen.getByRole("checkbox", { name: "Select Person 2" }),
    ).toBeChecked();
    await user.click(screen.getByRole("checkbox", { name: "Select Person 1" }));
    expect(handlers.onToggleSelect).toHaveBeenCalledWith("1", true);
    await user.click(screen.getByRole("button", { name: "Apply again" }));
    expect(handlers.onApplyAgain).toHaveBeenCalledWith(people[1]);
  });

  test("drops the selection column when not selectable", () => {
    renderTable({ selectable: false });
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.getAllByRole("columnheader")).toHaveLength(4);
  });
});
