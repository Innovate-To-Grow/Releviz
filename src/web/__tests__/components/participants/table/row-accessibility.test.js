/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { screen } from "@testing-library/react";
import {
  renderRow,
  person,
  row,
} from "@/__tests__/components/participants/table/row-fixtures";
import { within } from "@testing-library/react";
describe("ParticipantRow", () => {
  test.each([
    ["Submitted", { submitted: true, invitationStatus: "accepted" }, "success"],
    ["Not submitted", { organizerManaged: true }, "secondary"],
    ["Invite failed", { invitationDelivery: "failed" }, "danger"],
    ["Sending invite…", { invitationDelivery: "queued" }, "info"],
    ["Started", { invitationStatus: "accepted" }, "info"],
    ["Invited", { invitationStatus: "sent" }, "info"],
    ["Not invited", { invitationStatus: "not_sent" }, "secondary"],
  ])(
    "the %s badge is one dotted badge in the %s tone",
    (label, overrides, tone) => {
      renderRow(person(overrides));
      const badges = row().querySelectorAll(".status-badge");
      expect(badges).toHaveLength(1);
      expect(badges[0]).toHaveTextContent(label);
      expect(badges[0]).toHaveClass(`bg-${tone}-subtle`);
      expect(badges[0].querySelector(".status-badge__dot")).not.toBeNull();
    },
  );

  test("Started does not look like Submitted", () => {
    renderRow(person({ invitationStatus: "accepted" }));
    expect(screen.getByText("Started")).not.toHaveClass("bg-success-subtle");
  });

  test("a conflict row with the select column spans five cells", () => {
    renderRow(person(), { conflict: { message: "Changed elsewhere." } });
    expect(
      within(screen.getAllByRole("row")[1]).getByRole("cell"),
    ).toHaveAttribute("colspan", "5");
  });

  test.each([
    ["with the selection column", {}, 4],
    ["without the selection column", { selectable: false }, 3],
  ])("every row part has an explicit role %s", (_label, props, cellsInRow) => {
    renderRow(person(), {
      conflict: { message: "Changed elsewhere." },
      ...props,
    });
    const [personRow, noticeRow] = screen.getAllByRole("row");
    expect(personRow).toHaveAttribute("role", "row");
    expect(noticeRow).toHaveAttribute("role", "row");
    expect(personRow.querySelectorAll('td[role="cell"]')).toHaveLength(
      cellsInRow,
    );
    expect(personRow.querySelectorAll("td:not([role])")).toHaveLength(0);
    expect(within(personRow).getByRole("rowheader")).toHaveAttribute(
      "role",
      "rowheader",
    );
    expect(noticeRow.querySelector("td")).toHaveAttribute("role", "cell");
  });
});
