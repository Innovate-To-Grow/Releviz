/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/roster/support/roster-mocks";

import "@testing-library/jest-dom";

import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { fetchRoster, patchRosterBulk } from "@/lib/api/roster";
import {
  resetPanel,
  renderPanel,
  menuItem,
  findToast,
} from "@/__tests__/components/roster/support/panel";
import {
  rosterResponse,
  participant,
  second,
} from "@/__tests__/components/roster/support/people";

beforeEach(resetPanel);

describe("RosterPanel selection and bulk changes", () => {
  test("selects a page, everyone matching, and applies weight and counting in bulk", async () => {
    const onResultsInvalidated = jest.fn();
    fetchRoster.mockResolvedValue({
      ...rosterResponse([participant(), second]),
      pagination: { page: 1, pageSize: 2, total: 60, pages: 30 },
    });
    await renderPanel({ onResultsInvalidated });
    fireEvent.click(await screen.findByLabelText("Select Temp Person"));
    const bar = screen.getByRole("region", { name: "Selected people" });
    expect(bar).toHaveTextContent("1 selected");

    fireEvent.click(screen.getByLabelText("Select everyone on this page"));
    expect(bar).toHaveTextContent("2 selected");
    fireEvent.click(
      screen.getByRole("button", { name: "Select all 60 matching" }),
    );
    expect(bar).toHaveTextContent("60 selected · everyone matching the filter");
    expect(
      screen.getByText("Everyone matching the filter is selected (60)."),
    ).toBeInTheDocument();

    // A change to everyone matching is confirmed first.
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    fireEvent.click(menuItem("Set weight…"));
    const weightDialog = await screen.findByRole("dialog", {
      name: "Set weight",
    });
    fireEvent.change(within(weightDialog).getByLabelText("Weight"), {
      target: { value: "0.5" },
    });
    fireEvent.click(
      within(weightDialog).getByRole("button", { name: "Apply" }),
    );
    const confirm = await screen.findByRole("dialog", {
      name: "Apply to 60 people?",
    });
    fireEvent.click(within(confirm).getByRole("button", { name: "Cancel" }));
    expect(patchRosterBulk).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "More" }));
    fireEvent.click(menuItem("Count in results"));
    fireEvent.click(
      within(
        await screen.findByRole("dialog", { name: "Apply to 60 people?" }),
      ).getByRole("button", { name: "Apply" }),
    );
    await waitFor(() =>
      expect(patchRosterBulk).toHaveBeenCalledWith(
        "ROSTER1",
        {
          filter: { all: true },
          updates: { included: true },
          idempotencyKey: "roster-key",
        },
        "token",
      ),
    );
    expect(
      await findToast("2 people now count in the results."),
    ).toBeInTheDocument();
    expect(onResultsInvalidated).toHaveBeenCalledWith(8);
    // The selection survives the reload.
    expect(bar).toHaveTextContent("60 selected");

    // Unticking a row leaves select-all mode; the explicit ids stay.
    fireEvent.click(screen.getByLabelText("Select Second Person"));
    expect(bar).toHaveTextContent("1 selected");
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    fireEvent.click(menuItem("Leave out of results"));
    await waitFor(() =>
      expect(patchRosterBulk).toHaveBeenLastCalledWith(
        "ROSTER1",
        {
          participantIds: ["p-1"],
          updates: { included: false },
          idempotencyKey: "roster-key",
        },
        "token",
      ),
    );
    expect(
      await findToast("Left 2 people out of the results."),
    ).toBeInTheDocument();

    patchRosterBulk.mockRejectedValueOnce(new Error("Nope"));
    fireEvent.click(screen.getByRole("button", { name: "More" }));
    fireEvent.click(menuItem("Set weight…"));
    fireEvent.click(
      within(
        await screen.findByRole("dialog", { name: "Set weight" }),
      ).getByRole("button", { name: "Apply" }),
    );
    expect(await findToast("Nope")).toBeInTheDocument();

    // Select all again, then a filter change drops the everyone-matching
    // mode, and Clear drops the rest.
    fireEvent.click(screen.getByLabelText("Select everyone on this page"));
    fireEvent.click(
      screen.getByRole("button", { name: "Select all 60 matching" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Filter" }));
    fireEvent.click(
      within(screen.getByRole("group", { name: "Results" })).getByLabelText(
        "Counted",
      ),
    );
    expect(bar).toHaveTextContent("2 selected");
    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(
      screen.queryByRole("region", { name: "Selected people" }),
    ).not.toBeInTheDocument();
  });
});
