/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { render, within } from "@testing-library/react";
import { FilterButton } from "@/components/participants/actions/FilterPopover";
import { filterButton } from "@/__tests__/components/participants/actions/filter-button";
describe("FilterButton", () => {
  test("opens two radio groups wired to the API values", async () => {
    const user = userEvent.setup();
    const onChange = jest.fn();
    render(<FilterButton value={{}} onChange={onChange} />);
    expect(filterButton()).toHaveAttribute("aria-expanded", "false");
    expect(filterButton()).toHaveTextContent(/^Filter$/);

    await user.click(filterButton());
    expect(filterButton()).toHaveAttribute("aria-expanded", "true");
    const groups = screen.getAllByRole("group");
    expect(
      groups.map((group) => group.querySelector("legend").textContent),
    ).toEqual(["Response", "Results"]);
    expect(screen.queryByRole("group", { name: "Invitation" })).toBeNull();
    expect(
      within(groups[0])
        .getAllByRole("radio")
        .map((radio) => [radio.value, radio.labels[0].textContent]),
    ).toEqual([
      ["", "Any"],
      ["submitted", "Submitted"],
      ["not_submitted", "Not submitted"],
      ["not_invited", "Not invited yet"],
      ["sending", "Sending invite"],
      ["failed", "Invite failed"],
      ["invited", "Invited"],
      ["started", "Started"],
    ]);
    expect(within(groups[0]).getByRole("radio", { name: "Any" })).toBeChecked();
    expect(within(groups[1]).getByRole("radio", { name: "Any" })).toBeChecked();

    await user.click(
      within(groups[0]).getByRole("radio", { name: "Not submitted" }),
    );
    expect(onChange).toHaveBeenCalledWith({
      submitted: "false",
      invitationStatus: "",
      included: "",
    });
    await user.click(
      within(groups[0]).getByRole("radio", { name: "Invite failed" }),
    );
    expect(onChange).toHaveBeenLastCalledWith({
      submitted: "",
      invitationStatus: "failed",
      included: "",
    });
    await user.click(
      within(groups[1]).getByRole("radio", { name: "Left out" }),
    );
    expect(onChange).toHaveBeenLastCalledWith({
      submitted: "",
      invitationStatus: "",
      included: "false",
    });
    // The popover stays open for more choices.
    expect(screen.getAllByRole("group")).toHaveLength(2);
  });

  test.each([
    ["Any", { submitted: "", invitationStatus: "" }],
    ["Submitted", { submitted: "true", invitationStatus: "" }],
    ["Not submitted", { submitted: "false", invitationStatus: "" }],
    ["Not invited yet", { submitted: "false", invitationStatus: "not_sent" }],
    ["Sending invite", { submitted: "", invitationStatus: "queued" }],
    ["Invite failed", { submitted: "", invitationStatus: "failed" }],
    ["Invited", { submitted: "false", invitationStatus: "sent" }],
    ["Started", { submitted: "false", invitationStatus: "accepted" }],
  ])(
    "choosing Response %s sets both parameters and keeps Results",
    async (label, params) => {
      const user = userEvent.setup();
      const onChange = jest.fn();
      // Re-clicking the checked radio is no change, so start from another.
      const start =
        label === "Any"
          ? { submitted: "true", invitationStatus: "" }
          : { submitted: "", invitationStatus: "" };
      render(
        <FilterButton
          value={{ ...start, included: "false" }}
          onChange={onChange}
        />,
      );
      await user.click(filterButton());
      const response = screen.getByRole("group", { name: "Response" });
      await user.click(within(response).getByRole("radio", { name: label }));
      expect(onChange).toHaveBeenLastCalledWith({
        ...params,
        included: "false",
      });
    },
  );

  test("the Response group is single choice and reflects the parameters", async () => {
    const user = userEvent.setup();
    const checkedResponse = () =>
      within(screen.getByRole("group", { name: "Response" }))
        .getAllByRole("radio")
        .filter((radio) => radio.checked)
        .map((radio) => radio.labels[0].textContent);
    const { rerender } = render(
      <FilterButton
        value={{ submitted: "false", invitationStatus: "sent", included: "" }}
        onChange={jest.fn()}
      />,
    );
    await user.click(filterButton());
    expect(checkedResponse()).toEqual(["Invited"]);
    rerender(
      <FilterButton
        value={{ submitted: "true", invitationStatus: "failed", included: "" }}
        onChange={jest.fn()}
      />,
    );
    expect(checkedResponse()).toEqual(["Invite failed"]);
    rerender(
      <FilterButton
        value={{ submitted: "", invitationStatus: "queued", included: "" }}
        onChange={jest.fn()}
      />,
    );
    expect(checkedResponse()).toEqual(["Sending invite"]);
    rerender(
      <FilterButton
        value={{ submitted: "false", invitationStatus: "", included: "" }}
        onChange={jest.fn()}
      />,
    );
    expect(checkedResponse()).toEqual(["Not submitted"]);
  });
});
