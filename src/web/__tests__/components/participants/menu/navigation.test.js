/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import MenuButton from "@/components/participants/controls/MenuButton";
import {
  items,
  trigger,
} from "@/__tests__/components/participants/menu/menu-items";

describe("MenuButton", () => {
  test("opens on click, lists visible items and closes after a choice", async () => {
    const user = userEvent.setup();
    const list = items({ two: { hidden: true } });
    render(
      <MenuButton
        label="Open menu"
        header={<span>Header line</span>}
        items={list}
      />,
    );

    expect(trigger()).toHaveAttribute("aria-haspopup", "menu");
    expect(trigger()).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();

    await user.click(trigger());
    expect(trigger()).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("menu")).toBeInTheDocument();
    expect(screen.getByText("Header line")).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "First" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: /Second/ })).toBeNull();
    expect(screen.getByRole("menuitem", { name: "Third" })).toHaveClass(
      "text-danger",
    );

    await user.click(screen.getByRole("menuitem", { name: "Third" }));
    expect(list[2].onSelect).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(trigger()).toHaveFocus();
  });

  test("renders descriptions and disabled items", async () => {
    const user = userEvent.setup();
    const list = items({ one: { disabled: true } });
    render(<MenuButton label="Open menu" items={list} />);
    await user.click(trigger());
    expect(screen.getByRole("menuitem", { name: /Second/ })).toHaveTextContent(
      "More about it",
    );
    expect(screen.getByRole("menuitem", { name: "First" })).toBeDisabled();
    await user.click(screen.getByRole("menuitem", { name: "First" }));
    expect(list[0].onSelect).not.toHaveBeenCalled();
    expect(screen.getByRole("menu")).toBeInTheDocument();
  });

  test("ArrowDown and ArrowUp open the menu with the first or last item focused", () => {
    const { unmount } = render(
      <MenuButton label="Open menu" items={items()} />,
    );
    fireEvent.keyDown(trigger(), { key: "ArrowDown" });
    expect(screen.getByRole("menuitem", { name: "First" })).toHaveFocus();
    // Pressing again while open just moves focus into the menu.
    fireEvent.keyDown(trigger(), { key: "ArrowUp" });
    expect(screen.getByRole("menuitem", { name: "Third" })).toHaveFocus();
    fireEvent.keyDown(trigger(), { key: "ArrowDown" });
    expect(screen.getByRole("menuitem", { name: "First" })).toHaveFocus();
    fireEvent.keyDown(trigger(), { key: "Enter" });
    expect(screen.getByRole("menu")).toBeInTheDocument();
    unmount();

    render(<MenuButton label="Open menu" items={items()} />);
    fireEvent.keyDown(trigger(), { key: "ArrowUp" });
    expect(screen.getByRole("menuitem", { name: "Third" })).toHaveFocus();
  });

  test("arrows wrap, Home and End jump, and disabled items are skipped", () => {
    render(
      <MenuButton
        label="Open menu"
        items={items({ two: { disabled: true } })}
      />,
    );
    fireEvent.keyDown(trigger(), { key: "ArrowDown" });
    const menu = screen.getByRole("menu");
    const first = screen.getByRole("menuitem", { name: "First" });
    const third = screen.getByRole("menuitem", { name: "Third" });
    expect(first).toHaveFocus();

    fireEvent.keyDown(menu, { key: "ArrowDown" });
    expect(third).toHaveFocus();
    fireEvent.keyDown(menu, { key: "ArrowDown" });
    expect(first).toHaveFocus();
    fireEvent.keyDown(menu, { key: "ArrowUp" });
    expect(third).toHaveFocus();
    fireEvent.keyDown(menu, { key: "Home" });
    expect(first).toHaveFocus();
    fireEvent.keyDown(menu, { key: "End" });
    expect(third).toHaveFocus();
    fireEvent.keyDown(menu, { key: "a" });
    expect(third).toHaveFocus();
  });
});
