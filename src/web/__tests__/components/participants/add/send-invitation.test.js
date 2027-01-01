/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  resetAddForm,
  restoreAddForm,
  renderPanel,
  name,
  email,
  added,
} from "@/__tests__/components/participants/add/add-form";

beforeEach(resetAddForm);

afterEach(restoreAddForm);

describe("AddPersonPanel", () => {
  test("Add and send invitation adds without sending, then reviews the invitation", async () => {
    const user = userEvent.setup();
    let settle;
    const onSendInvitation = jest.fn(
      () =>
        new Promise((resolve) => {
          settle = resolve;
        }),
    );
    const handlers = renderPanel({ onSendInvitation });
    await user.type(name(), "Grace");
    await user.type(email(), "grace@example.com");
    await user.click(
      screen.getByRole("button", { name: "Add and send invitation" }),
    );
    await waitFor(() => expect(onSendInvitation).toHaveBeenCalledTimes(1));
    expect(handlers.onAdd.mock.calls[0][0]).toMatchObject({
      sendInvitation: false,
      idempotencyKey: "key-1",
    });
    expect(onSendInvitation).toHaveBeenCalledWith(
      expect.objectContaining({ id: "21" }),
    );
    // The person is on the list whatever the send dialog decides.
    expect(screen.getByRole("status")).toHaveTextContent(
      "Grace Hopper was added. No invitation was sent.",
    );

    // Closed without sending: the invitation is still on offer.
    await act(async () => settle(false));
    expect(screen.getByRole("status")).toHaveTextContent(
      "Grace Hopper was added. No invitation was sent.",
    );
    await user.click(screen.getByRole("button", { name: "Send invitation" }));
    expect(onSendInvitation).toHaveBeenCalledTimes(2);

    // Sent from there: the line says so and the offer goes away.
    await act(async () => settle(true));
    expect(screen.getByRole("status")).toHaveTextContent(
      "Grace Hopper was added and their invitation is queued.",
    );
    expect(
      screen.queryByRole("button", { name: "Send invitation" }),
    ).toBeNull();
    expect(screen.getByRole("button", { name: "Open" })).toBeInTheDocument();
  });

  test("Add and send invitation sends at once when the dialog confirms, and never for someone without an email", async () => {
    const user = userEvent.setup();
    const onSendInvitation = jest.fn().mockResolvedValue(true);
    const onAdd = jest
      .fn()
      .mockResolvedValueOnce(added())
      .mockResolvedValueOnce(
        added({ participant: { organizerManaged: true } }),
      );
    renderPanel({ onAdd, onSendInvitation });
    await user.type(name(), "Grace");
    await user.type(email(), "grace@example.com");
    await user.click(
      screen.getByRole("button", { name: "Add and send invitation" }),
    );
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Grace Hopper was added and their invitation is queued.",
    );

    // The server filed this one under the organizer: nobody to invite.
    await user.type(name(), "Grace");
    await user.type(email(), "grace@example.com");
    await user.click(
      screen.getByRole("button", { name: "Add and send invitation" }),
    );
    await waitFor(() => expect(onAdd).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Grace Hopper was added.",
    );
    expect(onSendInvitation).toHaveBeenCalledTimes(1);
  });

  test("Add and send invitation without a send handler only adds", async () => {
    const user = userEvent.setup();
    const handlers = renderPanel();
    await user.type(name(), "Grace");
    await user.type(email(), "grace@example.com");
    await user.click(
      screen.getByRole("button", { name: "Add and send invitation" }),
    );
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Grace Hopper was added. No invitation was sent.",
    );
    expect(handlers.onAdd.mock.calls[0][0].sendInvitation).toBe(false);
    expect(
      screen.queryByRole("button", { name: "Send invitation" }),
    ).toBeNull();
  });
});
