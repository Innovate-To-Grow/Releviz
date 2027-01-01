/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { render, within, fireEvent } from "@testing-library/react";
import {
  FilterButton,
  FilterChips,
} from "@/components/participants/actions/FilterPopover";
import { filterButton } from "@/__tests__/components/participants/actions/filter-button";
describe("FilterButton", () => {
  test("every radio has a unique id and a label, and each group shares one name", async () => {
    const user = userEvent.setup();
    render(<FilterButton value={{}} onChange={jest.fn()} />);
    await user.click(filterButton());
    const radios = screen.getAllByRole("radio");
    expect(radios).toHaveLength(11);
    expect(new Set(radios.map((radio) => radio.id)).size).toBe(11);
    radios.forEach((radio) => expect(radio.labels).toHaveLength(1));
    ["Response", "Results"].forEach((legend) => {
      const inGroup = within(
        screen.getByRole("group", { name: legend }),
      ).getAllByRole("radio");
      expect(new Set(inGroup.map((radio) => radio.name)).size).toBe(1);
    });
    expect(new Set(radios.map((radio) => radio.name)).size).toBe(2);
  });

  test("counts active filters and reflects the current value", async () => {
    const user = userEvent.setup();
    render(
      <FilterButton
        value={{ submitted: "true", invitationStatus: "", included: "true" }}
        onChange={jest.fn()}
      />,
    );
    expect(filterButton()).toHaveTextContent("Filter2 active");
    await user.click(filterButton());
    expect(screen.getByRole("radio", { name: "Submitted" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Counted" })).toBeChecked();
  });

  test.each([
    [{}, /^Filter$/],
    [{ submitted: "false", invitationStatus: "not_sent" }, "Filter1 active"],
    [{ submitted: "false", invitationStatus: "accepted" }, "Filter1 active"],
    [{ submitted: "", invitationStatus: "failed" }, "Filter1 active"],
    [{ invitationStatus: "queued", included: "false" }, "Filter2 active"],
    [{ included: "true" }, "Filter1 active"],
  ])(
    "the Response group counts as one active filter for %j",
    (value, expected) => {
      render(<FilterButton value={value} onChange={jest.fn()} />);
      expect(filterButton()).toHaveTextContent(expected);
    },
  );

  test("closes on Escape (refocusing the button) and on an outside press", async () => {
    const user = userEvent.setup();
    render(
      <div>
        <FilterButton value={{}} onChange={jest.fn()} />
        <button type="button">Elsewhere</button>
      </div>,
    );
    await user.click(filterButton());
    fireEvent.keyDown(screen.getByRole("radio", { name: "Invite failed" }), {
      key: "Escape",
    });
    expect(screen.queryByRole("group")).toBeNull();
    expect(filterButton()).toHaveFocus();

    await user.click(filterButton());
    fireEvent.pointerDown(screen.getByRole("button", { name: "Elsewhere" }));
    expect(screen.queryByRole("group")).toBeNull();
  });

  test("can be disabled", () => {
    render(<FilterButton value={{}} onChange={jest.fn()} disabled />);
    expect(filterButton()).toBeDisabled();
  });
});

describe("FilterChips", () => {
  test("renders nothing without chips", () => {
    const { container } = render(
      <FilterChips chips={[]} onRemove={jest.fn()} onClearAll={jest.fn()} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  test("each chip removes its filter and Clear all clears them", async () => {
    const user = userEvent.setup();
    const onRemove = jest.fn();
    const onClearAll = jest.fn();
    render(
      <FilterChips
        chips={[
          { key: "response", label: "Response: Not submitted" },
          { key: "group", label: "Group: Design" },
        ]}
        onRemove={onRemove}
        onClearAll={onClearAll}
      />,
    );
    const list = screen.getByRole("list", { name: "Active filters" });
    expect(list).toHaveClass("participants-chips");
    await user.click(
      screen.getByRole("button", { name: "Remove filter Group: Design" }),
    );
    expect(onRemove).toHaveBeenCalledWith("group");
    await user.click(
      screen.getByRole("button", {
        name: "Remove filter Response: Not submitted",
      }),
    );
    expect(onRemove).toHaveBeenLastCalledWith("response");
    await user.click(screen.getByRole("button", { name: "Clear all" }));
    expect(onClearAll).toHaveBeenCalledTimes(1);
  });
});
