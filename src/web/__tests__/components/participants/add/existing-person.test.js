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
  added,
  name,
  email,
  add,
} from "@/__tests__/components/participants/add/add-form";

beforeEach(resetAddForm);

afterEach(restoreAddForm);

describe("AddPersonPanel", () => {
  test("an existing person is reported with Open and, when uninvited, Send invitation", async () => {
    const user = userEvent.setup();
    const onSendInvitation = jest.fn();
    const handlers = renderPanel({
      onAdd: jest.fn().mockResolvedValue(added({ alreadyExisted: true })),
      onSendInvitation,
    });
    await user.type(name(), "Grace");
    await user.type(email(), "grace@example.com");
    await user.click(add());
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Grace Hopper is already on the list, so nothing was added.",
    );
    await user.click(screen.getByRole("button", { name: "Send invitation" }));
    expect(onSendInvitation).toHaveBeenCalledWith(
      expect.objectContaining({ id: "21" }),
    );
    // A handler that settles nothing leaves the offer in place.
    expect(
      await screen.findByRole("button", { name: "Send invitation" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Open" }));
    expect(handlers.onOpenPerson).toHaveBeenCalled();
  });

  test("Add and send invitation for someone already on the list reviews their invitation", async () => {
    const user = userEvent.setup();
    const onSendInvitation = jest.fn().mockResolvedValue(true);
    renderPanel({
      onAdd: jest.fn().mockResolvedValue(added({ alreadyExisted: true })),
      onSendInvitation,
    });
    await user.type(name(), "Grace");
    await user.type(email(), "grace@example.com");
    await user.click(
      screen.getByRole("button", { name: "Add and send invitation" }),
    );
    await waitFor(() => expect(onSendInvitation).toHaveBeenCalledTimes(1));
    expect(screen.getByRole("status")).toHaveTextContent(
      "Grace Hopper is already on the list, so nothing was added.",
    );
    await waitFor(() =>
      expect(
        screen.queryByRole("button", { name: "Send invitation" }),
      ).toBeNull(),
    );
  });

  test("an already-invited existing person only offers Open", async () => {
    const user = userEvent.setup();
    const onSendInvitation = jest.fn();
    renderPanel({
      onAdd: jest.fn().mockResolvedValue(
        added({
          alreadyExisted: true,
          participant: { invitationStatus: "sent" },
        }),
      ),
      onSendInvitation,
    });
    await user.type(name(), "Grace");
    await user.type(email(), "grace@example.com");
    await user.click(add());
    await screen.findByRole("status");
    expect(
      screen.queryByRole("button", { name: "Send invitation" }),
    ).toBeNull();
    expect(screen.getByRole("button", { name: "Open" })).toBeInTheDocument();

    // Asking to send them one reviews nothing: they were invited already.
    await user.type(name(), "Grace");
    await user.type(email(), "grace@example.com");
    await user.click(
      screen.getByRole("button", { name: "Add and send invitation" }),
    );
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Grace Hopper is already on the list, so nothing was added.",
    );
    expect(onSendInvitation).not.toHaveBeenCalled();
  });
});
