/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import GroupFilterButton from "@/components/participants/groups/GroupFilterButton";
import { UNGROUPED } from "@/lib/roster/participants";
import {
  Controlled,
  arrowTo,
  renderButton,
} from "@/__tests__/components/participants/group-filter/filter-options";

describe("GroupFilterButton", () => {
  test("arrow keys apply each option without closing; Enter or a click closes", async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    render(<Controlled onChange={onChange} />);
    const radio = (name) => screen.getByRole("radio", { name });
    const list = () => screen.queryByRole("group", { name: "Show" });
    await user.click(screen.getByRole("button", { name: "Group: Everyone" }));

    arrowTo(radio("Everyone"), radio("Design"));
    expect(onChange).toHaveBeenLastCalledWith("Design");
    expect(radio("Design")).toBeChecked();
    expect(list()).toBeInTheDocument();

    arrowTo(radio("Design"), radio("Engineering"));
    expect(onChange).toHaveBeenLastCalledWith("Engineering");
    expect(list()).toBeInTheDocument();

    fireEvent.keyDown(radio("Engineering"), { key: "Enter" });
    expect(list()).toBeNull();
    const trigger = screen.getByRole("button", { name: "Group: Engineering" });
    expect(trigger).toHaveFocus();
    expect(onChange).toHaveBeenCalledTimes(2);

    await user.click(trigger);
    await user.click(radio("No group"));
    expect(onChange).toHaveBeenLastCalledWith(UNGROUPED);
    expect(list()).toBeNull();
  });

  test("Enter picks the focused option and closes", async () => {
    const user = userEvent.setup();
    const handlers = renderButton();
    const trigger = screen.getByRole("button", { name: "Group: Everyone" });
    await user.click(trigger);
    fireEvent.keyDown(screen.getByRole("radio", { name: "Design" }), {
      key: "Enter",
    });
    expect(handlers.onChange).toHaveBeenCalledWith("Design");
    expect(screen.queryByRole("group", { name: "Show" })).toBeNull();
    expect(trigger).toHaveFocus();
  });

  test("an arrow key that lands on the only option keeps the popover open", async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    render(<GroupFilterButton onChange={onChange} />);
    await user.click(screen.getByRole("button", { name: "Group: Everyone" }));
    const only = screen.getByRole("radio", { name: "Everyone" });
    arrowTo(only, only);
    expect(screen.getByRole("group", { name: "Show" })).toBeInTheDocument();
    await user.click(only);
    expect(screen.queryByRole("radio")).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });
});
