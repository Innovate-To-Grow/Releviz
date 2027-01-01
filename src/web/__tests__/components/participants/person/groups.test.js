/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  renderPanel,
  person,
  save,
} from "@/__tests__/components/participants/person/person-details";

describe("PersonPanel", () => {
  test("the group picker updates the draft and Save sends the membership diff", async () => {
    const user = userEvent.setup();
    const onOpenGroupPicker = jest
      .fn()
      .mockResolvedValueOnce({ addGroupIds: [2, 2], removeGroupIds: [1] })
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ allGroups: true });
    const handlers = renderPanel(person(), { onOpenGroupPicker });
    await user.click(screen.getByRole("button", { name: "+ Add to group" }));
    expect(onOpenGroupPicker).toHaveBeenCalledWith({
      allGroups: "none",
      byGroup: { 1: "all" },
    });
    const list = () => screen.getByRole("list", { name: "Groups" });
    await waitFor(() => expect(list()).toHaveTextContent("Engineering"));
    expect(list()).not.toHaveTextContent("Design");

    await user.click(screen.getByRole("button", { name: "+ Add to group" }));
    await waitFor(() => expect(onOpenGroupPicker).toHaveBeenCalledTimes(2));
    expect(list()).toHaveTextContent("Engineering");

    await user.click(screen.getByRole("button", { name: "+ Add to group" }));
    await waitFor(() =>
      expect(list()).toHaveTextContent(
        "Every group, including groups added later",
      ),
    );
    await user.click(save());
    await waitFor(() =>
      expect(handlers.onSave).toHaveBeenCalledWith({
        addGroupIds: [2],
        removeGroupIds: [1],
        allGroups: true,
      }),
    );
  });

  test("shows No group and unknown group ids gracefully", () => {
    renderPanel(person({ groups: [{ id: 7, name: "Ops" }] }), { groups: [] });
    expect(screen.getByRole("list", { name: "Groups" })).toHaveTextContent(
      "Ops",
    );
    const { unmount } = renderPanel(person({ groups: [] }));
    expect(
      screen.getAllByRole("list", { name: "Groups" })[1],
    ).toHaveTextContent("No group");
    unmount();
  });
});
