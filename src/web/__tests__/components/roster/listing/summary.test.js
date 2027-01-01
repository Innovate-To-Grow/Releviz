/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/roster/support/roster-mocks";

import "@testing-library/jest-dom";

import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { createRef } from "react";
import RosterPanel from "@/components/schedule/RosterPanel";
import { fetchRoster, patchRosterBulk } from "@/lib/api/roster";
import {
  resetPanel,
  renderPanel,
  rowFor,
  findToast,
  openPerson,
} from "@/__tests__/components/roster/support/panel";
import {
  rosterResponse,
  participant,
  second,
  event,
} from "@/__tests__/components/roster/support/people";

beforeEach(resetPanel);

describe("RosterPanel states", () => {
  test("reports a failed load with a retry and clears it after a silent reload", async () => {
    fetchRoster
      .mockRejectedValueOnce(new Error("offline"))
      .mockRejectedValueOnce(new Error(""))
      .mockResolvedValue(rosterResponse([participant()]));
    const panel = createRef();
    await renderPanel({ ref: panel });
    expect(await screen.findByRole("alert")).toHaveTextContent("offline");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Unable to load the participant list.",
      ),
    );
    await act(async () => {
      await panel.current.refresh("token", { silent: true });
    });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByText(/^Temp Person/)).toBeInTheDocument();
  });

  test("summarises the whole list and offers the left-out banner", async () => {
    const onResultsInvalidated = jest.fn();
    fetchRoster.mockResolvedValue(
      rosterResponse([participant({ included: false }), second]),
    );
    await renderPanel({ onResultsInvalidated });
    expect(
      await screen.findByText(
        "2 people · 1 submitted · 1 not submitted · 2 groups",
      ),
    ).toBeInTheDocument();
    const banner = screen.getByText("1 person is left out of the results.");
    expect(banner).toBeInTheDocument();
    const row = rowFor("Temp Person");
    expect(within(row).getByText("Left out of results")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Show them" }));
    await waitFor(() =>
      expect(fetchRoster).toHaveBeenLastCalledWith(
        "ROSTER1",
        expect.objectContaining({ included: "false", page: 1 }),
        "token",
      ),
    );
    expect(
      screen.getByRole("button", { name: "Remove filter Results: Left out" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/^Showing 2 of 2 people/)).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Count everyone again" }),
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
      await findToast("Everyone counts in the results again."),
    ).toBeInTheDocument();
    expect(onResultsInvalidated).toHaveBeenCalledWith(8);

    patchRosterBulk.mockRejectedValueOnce(new Error(""));
    fireEvent.click(
      screen.getByRole("button", { name: "Count everyone again" }),
    );
    expect(
      await findToast("Unable to change the results."),
    ).toBeInTheDocument();
    fireEvent.click(
      within(
        screen.getByRole("region", { name: "Notifications" }),
      ).getAllByRole("button", { name: "Dismiss" })[0],
    );
  });

  test("closes everything that could change the list once the event is no longer active", async () => {
    const { rerender } = await renderPanel();
    await openPerson();
    fireEvent.click(screen.getByLabelText("Select Second Person"));
    rerender(
      <RosterPanel
        event={{ ...event, status: "closed" }}
        setEvent={jest.fn()}
        getToken={jest.fn().mockResolvedValue("token")}
      />,
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("region", { name: "Selected people" }),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText("Select Second Person")).toBeDisabled();
  });
});
