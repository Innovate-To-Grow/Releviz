/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ManageGroupsPanel from "@/components/participants/groups/ManageGroupsPanel";
import {
  renderPanel,
  design,
} from "@/__tests__/components/participants/manage-groups/groups-panel";

describe("ManageGroupsPanel", () => {
  test("creates a group inline", async () => {
    const user = userEvent.setup();
    const handlers = renderPanel();
    await user.click(screen.getByRole("button", { name: "+ New group" }));
    const input = screen.getByRole("textbox", { name: "New group name" });
    await user.click(screen.getByRole("button", { name: "Create" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Enter a group name.");
    await user.type(input, "Ops");
    await user.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() => expect(handlers.onCreate).toHaveBeenCalledWith("Ops"));
    await waitFor(() => expect(screen.queryByRole("textbox")).toBeNull());

    await user.click(screen.getByRole("button", { name: "+ New group" }));
    fireEvent.keyDown(screen.getByRole("textbox"), { key: "Escape" });
    expect(screen.queryByRole("textbox")).toBeNull();
    await user.click(screen.getByRole("button", { name: "+ New group" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  test("a create the parent refuses keeps the form open", async () => {
    const user = userEvent.setup();
    renderPanel({ onCreate: jest.fn().mockResolvedValue(false) });
    await user.click(screen.getByRole("button", { name: "+ New group" }));
    await user.type(screen.getByRole("textbox"), "Ops");
    await user.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() =>
      expect(screen.getByRole("textbox")).toBeInTheDocument(),
    );
  });

  test("shows the parent's error and its own when a callback throws", async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <ManageGroupsPanel
        groups={[design]}
        error="Server said no."
        onSetIncluded={jest.fn().mockRejectedValue(new Error("Boom."))}
        onClose={jest.fn()}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Server said no.");
    rerender(
      <ManageGroupsPanel
        groups={[design]}
        onSetIncluded={jest.fn().mockRejectedValue(new Error("Boom."))}
        onClose={jest.fn()}
      />,
    );
    await user.click(
      screen.getByRole("checkbox", { name: "Count Design in the results" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent("Boom.");
    rerender(
      <ManageGroupsPanel
        groups={[design]}
        onSetIncluded={jest.fn().mockRejectedValue({})}
        onClose={jest.fn()}
      />,
    );
    await user.click(
      screen.getByRole("checkbox", { name: "Count Design in the results" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "That change could not be saved.",
    );
  });
});
