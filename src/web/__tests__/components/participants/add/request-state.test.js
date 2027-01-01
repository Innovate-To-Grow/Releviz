/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import AddPersonPanel from "@/components/participants/people/AddPersonPanel";
import {
  resetAddForm,
  restoreAddForm,
  added,
  renderPanel,
  name,
  email,
  add,
  phone,
  noEmail,
} from "@/__tests__/components/participants/add/add-form";

beforeEach(resetAddForm);

afterEach(restoreAddForm);

describe("AddPersonPanel", () => {
  test("keeps the typed values and the key on failure, and renews the key after an edit", async () => {
    const user = userEvent.setup();
    const onAdd = jest
      .fn()
      .mockRejectedValueOnce(new Error("Server busy."))
      .mockRejectedValueOnce({})
      .mockResolvedValue(added());
    renderPanel({ onAdd });
    await user.type(name(), "Grace");
    await user.type(email(), "grace@example.com");
    await user.click(add());
    expect(await screen.findByRole("alert")).toHaveTextContent("Server busy.");
    expect(name()).toHaveValue("Grace");
    expect(onAdd.mock.calls[0][0].idempotencyKey).toBe("key-1");

    await user.click(add());
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The person could not be added.",
    );
    expect(onAdd.mock.calls[1][0].idempotencyKey).toBe("key-1");

    await user.type(phone(), "+1 555 0100");
    await user.click(add());
    await waitFor(() => expect(onAdd).toHaveBeenCalledTimes(3));
    expect(onAdd.mock.calls[2][0].idempotencyKey).toBe("key-2");
  });

  test("reports a person whose result carries no participant", async () => {
    const user = userEvent.setup();
    renderPanel({
      onAdd: jest.fn().mockResolvedValue({ alreadyExisted: true }),
    });
    await user.type(name(), "Grace");
    await user.type(email(), "grace@example.com");
    await user.click(add());
    expect(await screen.findByRole("status")).toHaveTextContent(
      "They is already on the list, so nothing was added.",
    );
    expect(screen.queryByRole("button", { name: "Open" })).toBeNull();
  });

  test("Done closes, Add myself is offered when available, and read-only locks the form", async () => {
    const user = userEvent.setup();
    const handlers = renderPanel({ addMyselfAvailable: true });
    await user.click(screen.getByRole("button", { name: "Add myself" }));
    expect(handlers.onAddMyself).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole("button", { name: "Done" }));
    expect(handlers.onClose).toHaveBeenCalledTimes(1);

    const { unmount } = handlers;
    unmount();
    renderPanel({ readOnly: true, organizerEmail: "" });
    expect(screen.getByRole("status")).toHaveTextContent(
      "This event is not taking changes right now, so nobody can be added.",
    );
    expect(name()).toBeDisabled();
    expect(add()).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Add myself" })).toBeNull();
    expect(noEmail()).toHaveAccessibleDescription(
      "Blank = filed under your account email. They are never emailed.",
    );
    fireEvent.submit(name().closest("form"));
    expect(screen.queryByRole("alert")).toBeNull();
  });

  test("leaves Escape to a dialog stacked above it", () => {
    const onClose = jest.fn();
    const { rerender } = renderPanel({ onClose, dialogOpen: true });
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).not.toHaveBeenCalled();
    rerender(
      <AddPersonPanel onAdd={jest.fn()} onClose={onClose} dialogOpen={false} />,
    );
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test("disables the buttons while an add is in flight", async () => {
    const user = userEvent.setup();
    let resolveAdd;
    const handlers = renderPanel({
      onAdd: jest.fn(
        () =>
          new Promise((resolve) => {
            resolveAdd = resolve;
          }),
      ),
    });
    await user.type(name(), "Grace");
    await user.type(email(), "grace@example.com");
    await user.click(add());
    expect(add()).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Add and send invitation" }),
    ).toBeDisabled();
    expect(screen.getByRole("button", { name: "Done" })).toBeDisabled();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(handlers.onClose).not.toHaveBeenCalled();
    resolveAdd(added());
    await screen.findByRole("status");
    expect(add()).toBeEnabled();
  });
});
