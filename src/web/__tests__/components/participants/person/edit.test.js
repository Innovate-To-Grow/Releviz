/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  renderPanel,
  person,
  field,
  save,
} from "@/__tests__/components/participants/person/person-details";

describe("PersonPanel", () => {
  test("shows the person's details and sections, with Save disabled until dirty", () => {
    renderPanel(person(), {
      position: { index: 1, total: 4 },
      organizerEmail: "org@example.com",
    });
    const dialog = screen.getByRole("dialog", { name: "Ada Lovelace" });
    expect(dialog).toHaveTextContent(
      "Invited by email. Signs in with their link, no account.",
    );
    expect(screen.getByText("2 of 4")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Previous person" }),
    ).toBeEnabled();
    expect(screen.getByRole("button", { name: "Next person" })).toBeEnabled();
    expect(field("Full name")).toHaveValue("Ada Lovelace");
    expect(field("Email")).toHaveValue("ada@example.com");
    expect(field("Phone")).toHaveValue("");
    expect(field("Phone")).toHaveAccessibleDescription(
      "Never used to contact them",
    );
    expect(
      within(screen.getByRole("list", { name: "Groups" })).getByText("Design"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("checkbox", { name: "Count Ada Lovelace's answers" }),
    ).toBeChecked();
    expect(field("Weight")).toHaveValue(1);
    expect(field("Weight")).toHaveAccessibleDescription(
      "At 0, Ada Lovelace counts only in the unweighted score.",
    );
    expect(screen.getByText("Not sent")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Send invitation" }),
    ).toBeEnabled();
    expect(save()).toBeDisabled();
    // The backdrop and the header's x share a label; the x gets initial focus.
    expect(
      screen.getAllByRole("button", { name: "Close details" }).at(-1),
    ).toHaveFocus();
  });

  test("saves only the changed fields, then is clean again", async () => {
    const user = userEvent.setup();
    const handlers = renderPanel();
    await user.clear(field("Full name"));
    await user.type(field("Full name"), " Ada L. ");
    await user.type(field("Phone"), "+1 555 0100");
    await user.click(screen.getByRole("checkbox", { name: /Count/ }));
    await user.clear(field("Weight"));
    await user.type(field("Weight"), "0.5");
    expect(save()).toBeEnabled();
    await user.click(save());
    await waitFor(() =>
      expect(handlers.onSave).toHaveBeenCalledWith({
        name: "Ada L.",
        phone: "+1 555 0100",
        included: false,
        weight: 0.5,
      }),
    );
    await waitFor(() => expect(save()).toBeDisabled());
    expect(field("Full name")).toHaveValue("Ada L.");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(handlers.onClose).toHaveBeenCalledTimes(1);
    expect(
      screen.queryByRole("dialog", { name: "Discard your changes?" }),
    ).toBeNull();
  });

  test("validates every field before saving", async () => {
    const user = userEvent.setup();
    const handlers = renderPanel();
    await user.clear(field("Full name"));
    await user.clear(field("Email"));
    await user.type(field("Email"), "nope");
    await user.type(field("Phone"), "12");
    await user.clear(field("Weight"));
    await user.type(field("Weight"), "3");
    fireEvent.submit(field("Full name").closest("form"));
    const alerts = screen
      .getAllByRole("alert")
      .map((alert) => alert.textContent);
    expect(alerts).toEqual([
      "Full name is required.",
      "Enter a valid email address.",
      "Enter a phone number with 7 to 32 digits.",
      "Enter a weight between 0 and 1.",
    ]);
    expect(handlers.onSave).not.toHaveBeenCalled();
    await user.type(field("Full name"), "A");
    expect(screen.queryByText("Full name is required.")).toBeNull();
  });
});
