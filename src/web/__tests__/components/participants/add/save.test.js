/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  resetAddForm,
  restoreAddForm,
  renderPanel,
  name,
  noEmail,
  email,
  phone,
  add,
  added,
} from "@/__tests__/components/participants/add/add-form";

beforeEach(resetAddForm);

afterEach(restoreAddForm);

describe("AddPersonPanel", () => {
  test("adds a person, reports it, clears the form and refocuses Full name", async () => {
    const user = userEvent.setup();
    const handlers = renderPanel();
    expect(
      screen.getByRole("dialog", { name: "Add a person" }),
    ).toBeInTheDocument();
    expect(name()).toHaveFocus();
    expect(noEmail()).toHaveAccessibleDescription(
      "Blank = filed under org@example.com. They are never emailed.",
    );

    await user.type(name(), " Grace Hopper ");
    await user.type(email(), "Grace@Example.com");
    await user.type(phone(), "+1 555 0100");
    await user.click(add());
    await waitFor(() =>
      expect(handlers.onAdd).toHaveBeenCalledWith({
        name: "Grace Hopper",
        email: "grace@example.com",
        phone: "+1 555 0100",
        organizerManaged: false,
        sendInvitation: false,
        idempotencyKey: "key-1",
      }),
    );
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Grace Hopper was added. No invitation was sent.",
    );
    expect(name()).toHaveValue("");
    expect(email()).toHaveValue("");
    expect(phone()).toHaveValue("");
    expect(name()).toHaveFocus();
    await user.click(screen.getByRole("button", { name: "Open" }));
    expect(handlers.onOpenPerson).toHaveBeenCalledWith(
      expect.objectContaining({ id: "21" }),
    );
  });

  test("Enter submits and a server-side invitation is reported as queued", async () => {
    const user = userEvent.setup();
    const handlers = renderPanel({
      onAdd: jest.fn().mockResolvedValue(added({ autoInvited: true })),
    });
    await user.type(name(), "Grace");
    await user.type(email(), "grace@example.com{Enter}");
    await waitFor(() => expect(handlers.onAdd).toHaveBeenCalledTimes(1));
    expect(handlers.onAdd.mock.calls[0][0].sendInvitation).toBe(false);
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Grace Hopper was added and their invitation is queued.",
    );
  });
});
