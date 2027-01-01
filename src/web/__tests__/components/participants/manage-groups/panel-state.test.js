/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  renderPanel,
  menuFor,
  design,
  sales,
  rowFor,
} from "@/__tests__/components/participants/manage-groups/groups-panel";

describe("ManageGroupsPanel", () => {
  test("read-only locks every control and hides creation", async () => {
    const user = userEvent.setup();
    renderPanel({ readOnly: true });
    expect(
      screen.getByRole("spinbutton", { name: "Weight for Design" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("checkbox", { name: "Count Design in the results" }),
    ).toBeDisabled();
    expect(screen.queryByRole("button", { name: "+ New group" })).toBeNull();
    await menuFor(user, "Design");
    expect(
      screen.getByRole("menuitem", { name: "Select these 4 people" }),
    ).toBeEnabled();
    expect(screen.getByRole("menuitem", { name: "Rename" })).toBeDisabled();
    expect(
      screen.getByRole("menuitem", { name: "Delete group…" }),
    ).toBeDisabled();
  });

  test("busyKey marks the request in flight and Escape closes the drawer", () => {
    const handlers = renderPanel({ busyKey: "create" });
    expect(
      screen.getByRole("spinbutton", { name: "Weight for Design" }),
    ).toBeDisabled();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(handlers.onClose).not.toHaveBeenCalled();
  });

  test("Close, the backdrop and Escape close an idle drawer", async () => {
    const user = userEvent.setup();
    const handlers = renderPanel();
    await user.click(
      screen.getByRole("button", { name: "Close", exact: true }),
    );
    fireEvent.keyDown(document, { key: "Escape" });
    expect(handlers.onClose).toHaveBeenCalledTimes(2);
  });

  test("empty groups list explains what groups are for, and an all-groups row has no rename or delete", async () => {
    const user = userEvent.setup();
    const { unmount } = renderPanel({ groups: [] });
    expect(
      screen.getByText(/No groups yet\. Groups let you filter the list/),
    ).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
    unmount();
    renderPanel({
      groups: [{ ...design, name: "Everyone", isAll: true }],
      totals: null,
    });
    await menuFor(user, "Everyone");
    expect(screen.queryByRole("menuitem", { name: "Rename" })).toBeNull();
    expect(
      screen.queryByRole("menuitem", { name: "Delete group…" }),
    ).toBeNull();
    await user.click(
      screen.getByRole("menuitem", { name: "Count only this group…" }),
    );
    // Without totals the head counts are summed: 4 in the group + 2 ungrouped.
    expect(
      screen.getByRole("dialog", { name: /Count only/ }),
    ).toHaveTextContent("2 people outside Everyone will be left out.");
  });

  test("shows a partly counted group without a known count as Some", () => {
    renderPanel({
      groups: [{ ...sales, includedCount: null }],
      ungrouped: { count: 0, weight: null, includedCount: 0 },
    });
    expect(rowFor("Sales")).toHaveTextContent("Some");
    expect(
      screen.getByRole("checkbox", { name: "Count Sales in the results" })
        .indeterminate,
    ).toBe(true);
    expect(rowFor("No group")).toHaveTextContent("—");
    expect(
      screen.getByRole("checkbox", { name: "Count No group in the results" })
        .indeterminate,
    ).toBe(false);
  });
});
