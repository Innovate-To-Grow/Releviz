/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  renderPanel,
  field,
  person,
} from "@/__tests__/components/participants/person/person-details";

describe("PersonPanel", () => {
  test("closing with unsaved changes asks first", async () => {
    const user = userEvent.setup();
    const handlers = renderPanel();
    await user.type(field("Phone"), "+1 555 0100");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    const confirm = screen.getByRole("dialog", {
      name: "Discard your changes?",
    });
    expect(confirm).toHaveTextContent(
      "Your changes to Ada Lovelace haven't been saved.",
    );
    await user.click(screen.getByRole("button", { name: "Keep editing" }));
    expect(handlers.onClose).not.toHaveBeenCalled();
    expect(field("Phone")).toHaveValue("+1 555 0100");

    fireEvent.keyDown(document, { key: "Escape" });
    expect(
      screen.getByRole("dialog", { name: "Discard your changes?" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Discard" }));
    expect(handlers.onClose).toHaveBeenCalledTimes(1);
  });

  test("opening the schedule with unsaved changes asks first", async () => {
    const user = userEvent.setup();
    const p = person();
    const handlers = renderPanel(p);
    await user.type(field("Phone"), "+1 555 0100");
    await user.click(screen.getByRole("button", { name: "Edit schedule" }));
    expect(
      screen.getByRole("dialog", { name: "Discard your changes?" }),
    ).toBeInTheDocument();
    expect(handlers.onEditSchedule).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Keep editing" }));
    expect(handlers.onEditSchedule).not.toHaveBeenCalled();
    expect(field("Phone")).toHaveValue("+1 555 0100");

    await user.click(screen.getByRole("button", { name: "Edit schedule" }));
    await user.click(screen.getByRole("button", { name: "Discard" }));
    expect(handlers.onEditSchedule).toHaveBeenCalledWith(p);
    expect(handlers.onClose).not.toHaveBeenCalled();
    expect(field("Phone")).toHaveValue("");
  });

  test("moving to another person asks when dirty and goes straight there when clean", async () => {
    const user = userEvent.setup();
    const handlers = renderPanel(person(), {
      position: { index: 1, total: 3 },
    });
    await user.click(screen.getByRole("button", { name: "Next person" }));
    expect(handlers.onNext).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole("button", { name: "Previous person" }));
    expect(handlers.onPrev).toHaveBeenCalledTimes(1);

    await user.type(field("Phone"), "+1 555 0100");
    await user.click(screen.getByRole("button", { name: "Next person" }));
    await user.click(screen.getByRole("button", { name: "Discard" }));
    expect(handlers.onNext).toHaveBeenCalledTimes(2);
    expect(field("Phone")).toHaveValue("");

    await user.type(field("Phone"), "+1 555 0100");
    await user.click(screen.getByRole("button", { name: "Previous person" }));
    await user.click(screen.getByRole("button", { name: "Discard" }));
    expect(handlers.onPrev).toHaveBeenCalledTimes(2);
  });

  test("disables prev/next at the ends and hides them without a position", () => {
    const { unmount } = renderPanel(person(), {
      position: { index: 0, total: 1 },
    });
    expect(
      screen.getByRole("button", { name: "Previous person" }),
    ).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next person" })).toBeDisabled();
    unmount();
    renderPanel();
    expect(
      screen.queryByRole("button", { name: "Previous person" }),
    ).toBeNull();
  });
});
