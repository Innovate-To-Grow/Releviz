/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ParticipantRow from "@/components/participants/people/ParticipantRow";
import {
  renderRow,
  person,
  openMenu,
  row,
} from "@/__tests__/components/participants/table/row-fixtures";

describe("ParticipantRow", () => {
  test("a person answering with their own account has no schedule button", async () => {
    const user = userEvent.setup();
    renderRow(
      person({
        accountAccess: "full",
        canOrganizerEditAvailability: false,
        invitationStatus: "accepted",
        included: false,
        weight: 0.5,
      }),
    );
    const note = screen.getByText("Answers themselves");
    expect(note).toHaveAttribute(
      "title",
      "Ada Lovelace answered with their own account, so only they can change it.",
    );
    expect(screen.queryByRole("button", { name: /Edit schedule/ })).toBeNull();
    expect(screen.getByText("Weight 0.5")).toHaveClass("participants-tag");
    expect(screen.getByText("Left out of results")).toHaveClass(
      "participants-tag",
    );
    expect(screen.getByText("Started")).toHaveClass("status-badge");
    await openMenu(user);
    expect(
      screen.getByRole("menuitem", { name: "Resend invitation" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("menuitem", { name: "Count in results" }),
    ).toBeInTheDocument();
  });

  test("shows delivery states and a queued badge", () => {
    const { unmount } = render(
      <table>
        <tbody>
          <ParticipantRow
            participant={person({ invitationDelivery: "failed" })}
          />
        </tbody>
      </table>,
    );
    expect(screen.getByText("Invite failed")).toHaveClass("bg-danger-subtle");
    unmount();
    render(
      <table>
        <tbody>
          <ParticipantRow
            participant={person({
              invitationDelivery: "queued",
              invitationStatus: "sent",
            })}
          />
        </tbody>
      </table>,
    );
    expect(screen.getByText("Sending invite…")).toHaveClass("bg-info-subtle");
  });

  test("read-only rows keep the details but disable every change", async () => {
    const user = userEvent.setup();
    renderRow(person(), { readOnly: true, selected: true });
    expect(screen.getByRole("checkbox")).toBeDisabled();
    expect(row()).toHaveClass("participants-row--selected");
    await openMenu(user);
    expect(screen.getByRole("menuitem", { name: "Details" })).toBeEnabled();
    expect(
      screen.getByRole("menuitem", { name: "Send invitation" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("menuitem", { name: "Leave out of results" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("menuitem", { name: "Remove from event…" }),
    ).toBeDisabled();
  });

  test("hides the checkbox when not selectable and spans the conflict notice", async () => {
    const user = userEvent.setup();
    const p = person();
    const handlers = renderRow(p, {
      selectable: false,
      conflict: { message: "Ada Lovelace was changed in another session." },
    });
    expect(screen.queryByRole("checkbox")).toBeNull();
    const rows = screen.getAllByRole("row");
    expect(rows).toHaveLength(2);
    expect(rows[1]).toHaveClass("participants-row__notice");
    expect(within(rows[1]).getByRole("cell")).toHaveAttribute("colspan", "4");
    expect(rows[1]).toHaveTextContent(
      "Ada Lovelace was changed in another session.",
    );
    await user.click(screen.getByRole("button", { name: "Apply again" }));
    expect(handlers.onApplyAgain).toHaveBeenCalledWith(p);
    await user.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(handlers.onDismissConflict).toHaveBeenCalledWith(p);
  });

  test("works without any handlers", async () => {
    const user = userEvent.setup();
    render(
      <table>
        <tbody>
          <ParticipantRow participant={person({ groups: undefined })} />
        </tbody>
      </table>,
    );
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: /^Ada Lovelace/ }));
    await user.click(screen.getByRole("button", { name: "Edit schedule" }));
    await openMenu(user);
    await user.click(screen.getByRole("menuitem", { name: "Details" }));
    expect(screen.getByText("No group")).toBeInTheDocument();
  });
});
