/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { screen } from "@testing-library/react";
import {
  people,
  renderTable,
  person,
  pageBox,
} from "@/__tests__/components/participants/table/table-fixtures";
import { render, within } from "@testing-library/react";
import ParticipantTable from "@/components/participants/people/ParticipantTable";
describe("ParticipantTable", () => {
  test.each([
    ["with", {}, 5],
    ["without", { selectable: false }, 4],
  ])(
    "the helper and notice rows span every column %s the selection column",
    (_label, props, columns) => {
      renderTable({
        selectedIds: new Set(["1", "2", "3"]),
        total: 12,
        conflicts: { 2: { message: "Person 2 changed elsewhere." } },
        ...props,
      });
      expect(screen.getAllByRole("columnheader")).toHaveLength(columns);
      const table = screen.getByRole("table");
      const spans = [
        ...table.querySelectorAll(
          ".participants-table__helper td, .participants-row__notice td",
        ),
      ].map((cell) => cell.getAttribute("colspan"));
      expect(spans).toEqual([String(columns), String(columns)]);
    },
  );

  test("every person gets one response badge and there is no invitation column", () => {
    renderTable({
      participants: [
        person(1),
        person(2, { submitted: true }),
        person(3, { invitationDelivery: "failed" }),
      ],
    });
    const table = screen.getByRole("table");
    expect(
      table.querySelectorAll(".participants-table__response"),
    ).toHaveLength(4);
    expect(table.querySelector(".participants-table__invitation")).toBeNull();
    const badges = [...table.querySelectorAll("tbody .status-badge")].map(
      (badge) => badge.textContent,
    );
    expect(badges).toEqual(["Not invited", "Submitted", "Invite failed"]);
  });

  test("an open-link event reads never-invited people as not submitted", () => {
    renderTable({
      participants: [person(1), person(2, { invitationStatus: "sent" })],
      openLink: true,
    });
    const badges = [
      ...screen.getByRole("table").querySelectorAll("tbody .status-badge"),
    ].map((badge) => badge.textContent);
    expect(badges).toEqual(["Not submitted", "Invited"]);
  });

  test.each([
    ["with the selection column", {}],
    ["without the selection column", { selectable: false }],
  ])("every table part has an explicit role %s", (_label, props) => {
    renderTable({
      selectedIds: new Set(["1", "2", "3"]),
      total: 12,
      conflicts: { 2: { message: "Person 2 changed elsewhere." } },
      ...props,
    });
    const table = screen.getByRole("table");
    const parts = [
      table,
      ...table.querySelectorAll("thead, tbody, tr, th, td"),
    ];
    const expected = (part) =>
      ({
        TABLE: "table",
        THEAD: "rowgroup",
        TBODY: "rowgroup",
        TR: "row",
        TD: "cell",
      })[part.tagName] ??
      (part.closest("thead") ? "columnheader" : "rowheader");
    expect(
      parts
        .filter((part) => part.getAttribute("role") !== expected(part))
        .map((part) => part.outerHTML.slice(0, 60)),
    ).toEqual([]);
    expect(table.querySelectorAll("tbody th")).toHaveLength(3);
    expect(table.querySelectorAll(".participants-table__helper")).toHaveLength(
      1,
    );
    expect(table.querySelectorAll(".participants-row__notice")).toHaveLength(1);
  });

  test("disables page selection when read-only or empty", () => {
    const { unmount } = render(
      <ParticipantTable participants={people} readOnly />,
    );
    expect(pageBox()).toBeDisabled();
    unmount();
    render(<ParticipantTable participants={[]} />);
    expect(pageBox()).toBeDisabled();
    expect(within(screen.getByRole("table")).getAllByRole("row")).toHaveLength(
      1,
    );
  });
});
