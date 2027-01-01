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
  add,
  name,
  email,
  phone,
  added,
  noEmail,
} from "@/__tests__/components/participants/add/add-form";

beforeEach(resetAddForm);

afterEach(restoreAddForm);

describe("AddPersonPanel", () => {
  test("validates name, email and phone, focusing the first problem", async () => {
    const user = userEvent.setup();
    const handlers = renderPanel();
    await user.click(add());
    expect(
      screen.getAllByRole("alert").map((alert) => alert.textContent),
    ).toEqual(["Full name is required.", "Email address is required."]);
    expect(name()).toHaveFocus();
    expect(handlers.onAdd).not.toHaveBeenCalled();

    await user.type(name(), "Grace");
    await user.type(email(), "nope");
    await user.click(add());
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Enter a valid email address.",
    );
    expect(email()).toHaveFocus();

    await user.clear(email());
    await user.type(email(), "grace@example.com");
    await user.type(phone(), "12");
    await user.click(add());
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Enter a phone number with 7 to 32 digits.",
    );
    expect(phone()).toHaveFocus();
    expect(handlers.onAdd).not.toHaveBeenCalled();
  });

  test("no-email mode hides the email field and files the person under the organizer", async () => {
    const user = userEvent.setup();
    const handlers = renderPanel({
      onAdd: jest
        .fn()
        .mockResolvedValue(added({ participant: { organizerManaged: true } })),
    });
    await user.click(noEmail());
    expect(screen.queryByLabelText(/^Email/)).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Add and send invitation" }),
    ).toBeNull();
    await user.type(name(), "Grace");
    await user.click(add());
    await waitFor(() =>
      expect(handlers.onAdd).toHaveBeenCalledWith(
        expect.objectContaining({
          email: "",
          organizerManaged: true,
          sendInvitation: false,
        }),
      ),
    );
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Grace Hopper was added.",
    );
    await user.click(
      screen.getByRole("button", { name: "Enter their schedule" }),
    );
    expect(handlers.onEnterSchedule).toHaveBeenCalledWith(
      expect.objectContaining({ organizerManaged: true }),
    );
    // Leaving no-email mode brings the email field back.
    await user.click(noEmail());
    expect(email()).toBeInTheDocument();
  });
});
