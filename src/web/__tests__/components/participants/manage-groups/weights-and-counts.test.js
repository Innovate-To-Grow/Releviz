/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { fireEvent, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  renderPanel,
  rowFor,
  design,
} from "@/__tests__/components/participants/manage-groups/groups-panel";

describe("ManageGroupsPanel", () => {
  test("lists every group and the No group bucket with counts, weight and counted state", () => {
    renderPanel();
    expect(screen.getByRole("dialog", { name: "Groups" })).toHaveTextContent(
      "Groups are labels for filtering and changing many people at once. Results use each person's weight and whether they count.",
    );
    expect(
      screen.getAllByRole("columnheader").map((cell) => cell.textContent),
    ).toEqual(["Group", "People", "Weight", "Counted", "Actions"]);
    expect(rowFor("Design")).toHaveTextContent("4 people");
    expect(
      screen.getByRole("spinbutton", { name: "Weight for Design" }),
    ).toHaveValue(1);
    expect(rowFor("Design")).toHaveTextContent("All");
    expect(
      screen.getByRole("spinbutton", { name: "Weight for Sales" }),
    ).toHaveAttribute("placeholder", "mixed");
    expect(rowFor("Sales")).toHaveTextContent("1 of 3");
    expect(
      screen.getByRole("checkbox", { name: "Count Sales in the results" })
        .indeterminate,
    ).toBe(true);
    expect(rowFor("Empty")).toHaveTextContent("0 people");
    expect(rowFor("Empty")).toHaveTextContent("—");
    expect(
      screen.getByRole("spinbutton", { name: "Weight for Empty" }),
    ).toBeDisabled();
    expect(rowFor("No group")).toHaveTextContent("2 people");
    expect(rowFor("No group")).toHaveTextContent("None");
    expect(
      screen.queryByRole("button", { name: "Actions for No group" }),
    ).toBeNull();
    expect(
      screen.getByRole("checkbox", { name: "Count No group in the results" }),
    ).not.toBeChecked();
  });

  test("weight saves on blur or Enter, validates, and skips no-ops", async () => {
    const user = userEvent.setup();
    const handlers = renderPanel();
    const input = screen.getByRole("spinbutton", { name: "Weight for Design" });
    await user.clear(input);
    await user.type(input, "0.5");
    fireEvent.keyDown(input, { key: "Enter" });
    fireEvent.blur(input);
    await waitFor(() =>
      expect(handlers.onSetWeight).toHaveBeenCalledWith(design, 0.5),
    );

    // Blurring without a draft does nothing.
    fireEvent.blur(input);
    expect(handlers.onSetWeight).toHaveBeenCalledTimes(1);

    // The same value again is not re-sent.
    await user.clear(input);
    await user.type(input, "1");
    fireEvent.blur(input);
    expect(handlers.onSetWeight).toHaveBeenCalledTimes(1);

    // Clearing the field leaves the weight alone.
    await user.clear(input);
    fireEvent.blur(input);
    expect(handlers.onSetWeight).toHaveBeenCalledTimes(1);

    // Out of range is refused with a message that clears on the next edit.
    await user.type(input, "5");
    fireEvent.blur(input);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Enter a weight between 0 and 1.",
    );
    await user.type(input, "0");
    expect(screen.queryByRole("alert")).toBeNull();

    const noGroup = screen.getByRole("spinbutton", {
      name: "Weight for No group",
    });
    await user.clear(noGroup);
    await user.type(noGroup, "0.75");
    fireEvent.blur(noGroup);
    await waitFor(() =>
      expect(handlers.onSetWeight).toHaveBeenLastCalledWith(
        expect.objectContaining({ id: null, name: "", count: 2 }),
        0.75,
      ),
    );
  });

  test("the counted checkbox reports the group and the next state", async () => {
    const user = userEvent.setup();
    const handlers = renderPanel();
    await user.click(
      screen.getByRole("checkbox", { name: "Count Design in the results" }),
    );
    expect(handlers.onSetIncluded).toHaveBeenCalledWith(design, false);
    await user.click(
      screen.getByRole("checkbox", { name: "Count No group in the results" }),
    );
    expect(handlers.onSetIncluded).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: null }),
      true,
    );
  });
});
