/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import MenuButton, {
  IconMenuButton,
} from "@/components/participants/controls/MenuButton";
import {
  items,
  trigger,
} from "@/__tests__/components/participants/menu/menu-items";

describe("MenuButton", () => {
  test("Escape and Tab close the menu and refocus the trigger", () => {
    render(<MenuButton label="Open menu" items={items()} />);
    fireEvent.keyDown(trigger(), { key: "ArrowDown" });
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Escape" });
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(trigger()).toHaveFocus();

    fireEvent.keyDown(trigger(), { key: "ArrowDown" });
    fireEvent.keyDown(screen.getByRole("menu"), { key: "Tab" });
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(trigger()).toHaveFocus();

    // Escape while closed is left alone.
    fireEvent.keyDown(trigger(), { key: "Escape" });
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  test("a pointer press outside closes the menu; one inside does not", async () => {
    const user = userEvent.setup();
    render(
      <div>
        <MenuButton label="Open menu" items={items()} />
        <button type="button">Elsewhere</button>
      </div>,
    );
    await user.click(trigger());
    fireEvent.pointerDown(screen.getByRole("menuitem", { name: "First" }));
    expect(screen.getByRole("menu")).toBeInTheDocument();
    fireEvent.pointerDown(screen.getByRole("button", { name: "Elsewhere" }));
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  test("keyboard navigation with no focusable items is a no-op", () => {
    render(
      <MenuButton
        label="Open menu"
        items={[{ key: "x", label: "Only", disabled: true }]}
      />,
    );
    trigger().focus();
    fireEvent.keyDown(trigger(), { key: "ArrowDown" });
    expect(trigger()).toHaveFocus();
    fireEvent.keyDown(screen.getByRole("menu"), { key: "ArrowDown" });
    expect(trigger()).toHaveFocus();
  });

  test("disabled and busy triggers cannot open", async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <MenuButton label="Open menu" items={items()} disabled />,
    );
    expect(trigger()).toBeDisabled();
    await user.click(trigger());
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    rerender(<MenuButton label="Open menu" items={items()} busy />);
    expect(trigger()).toBeDisabled();
    expect(trigger()).toHaveAttribute("aria-busy", "true");
  });

  test("aligns to the start when asked and names the menu after the label", async () => {
    const user = userEvent.setup();
    render(
      <MenuButton
        label={<span>Node label</span>}
        ariaLabel="Named menu"
        align="start"
        items={items()}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Named menu" }));
    const menu = screen.getByRole("menu", { name: "Named menu" });
    expect(menu).not.toHaveClass("dropdown-menu-end");
  });

  test("IconMenuButton renders the ⋯ glyph behind an accessible name", async () => {
    const user = userEvent.setup();
    const list = items();
    render(<IconMenuButton ariaLabel="Actions for Ada" items={list} />);
    const button = screen.getByRole("button", { name: "Actions for Ada" });
    expect(button).toHaveTextContent("⋯");
    await user.click(button);
    await user.click(screen.getByRole("menuitem", { name: "First" }));
    expect(list[0].onSelect).toHaveBeenCalled();
  });
});
