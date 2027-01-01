/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import PersonPanel from "@/components/participants/people/PersonPanel";
import {
  renderPanel,
  person,
  groups,
  field,
  save,
} from "@/__tests__/components/participants/person/person-details";

describe("PersonPanel", () => {
  test("surfaces conflicts, parent errors and a rejected save", async () => {
    const user = userEvent.setup();
    const { rerender } = renderPanel(person(), {
      conflict: { message: "Ada Lovelace was changed in another session." },
      error: "Could not save.",
      onSave: jest.fn().mockRejectedValue(new Error("Network down.")),
    });
    expect(screen.getByRole("status")).toHaveTextContent(
      "Ada Lovelace was changed in another session.",
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Could not save.");

    rerender(
      <PersonPanel
        participant={person()}
        groups={groups}
        onSave={jest.fn().mockRejectedValue(new Error("Network down."))}
        onClose={jest.fn()}
      />,
    );
    await user.type(field("Phone"), "+1 555 0100");
    await user.click(save());
    expect(await screen.findByRole("alert")).toHaveTextContent("Network down.");

    rerender(
      <PersonPanel
        participant={person()}
        groups={groups}
        onSave={jest.fn().mockRejectedValue({})}
        onClose={jest.fn()}
      />,
    );
    await user.click(save());
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The changes could not be saved.",
    );
  });

  test("read-only, a passed deadline and busy lock the form", async () => {
    const user = userEvent.setup();
    const { rerender, ...handlers } = renderPanel(person(), { readOnly: true });
    expect(field("Full name")).toBeDisabled();
    expect(field("Phone")).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Remove from event…" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Send invitation" }),
    ).toBeDisabled();
    expect(screen.getByRole("button", { name: "Edit schedule" })).toBeEnabled();
    fireEvent.submit(field("Full name").closest("form"));
    expect(handlers.onSave).not.toHaveBeenCalled();

    rerender(
      <PersonPanel
        participant={person()}
        groups={groups}
        deadlinePassed
        onClose={jest.fn()}
      />,
    );
    expect(field("Weight")).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "+ Add to group" }),
    ).toBeDisabled();

    rerender(
      <PersonPanel
        participant={person()}
        groups={groups}
        busy
        onClose={jest.fn()}
      />,
    );
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Edit schedule" }),
    ).toBeDisabled();
    expect(
      screen.getAllByRole("button", { name: "Close details" }).at(-1),
    ).toBeDisabled();
  });

  test("the schedule, invitation and remove actions hand back the participant", async () => {
    const user = userEvent.setup();
    const p = person();
    const handlers = renderPanel(p);
    await user.click(screen.getByRole("button", { name: "Edit schedule" }));
    await user.click(screen.getByRole("button", { name: "Send invitation" }));
    await user.click(
      screen.getByRole("button", { name: "Remove from event…" }),
    );
    expect(handlers.onEditSchedule).toHaveBeenCalledWith(p);
    expect(handlers.onSendInvitation).toHaveBeenCalledWith(p);
    expect(handlers.onRemove).toHaveBeenCalledWith(p);
  });

  test("renders nothing without a participant and resets when the person changes", async () => {
    const user = userEvent.setup();
    const { container, rerender } = render(
      <PersonPanel participant={null} onClose={jest.fn()} />,
    );
    expect(container).toBeEmptyDOMElement();
    rerender(
      <PersonPanel
        participant={person()}
        groups={groups}
        onClose={jest.fn()}
      />,
    );
    await user.type(field("Phone"), "+1 555 0100");
    rerender(
      <PersonPanel
        participant={person({ id: "12", name: "Grace Hopper" })}
        groups={groups}
        onClose={jest.fn()}
      />,
    );
    expect(
      screen.getByRole("dialog", { name: "Grace Hopper" }),
    ).toBeInTheDocument();
    expect(field("Phone")).toHaveValue("");
  });

  test("leaves Escape to a dialog the parent has open above the panel", async () => {
    const handlers = renderPanel(person(), { dialogOpen: true });
    fireEvent.keyDown(document, { key: "Escape" });
    expect(handlers.onClose).not.toHaveBeenCalled();
    expect(
      screen.getByRole("dialog", { name: "Ada Lovelace" }),
    ).toBeInTheDocument();
  });
});
