/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/roster/support/roster-mocks";

import "@testing-library/jest-dom";

import { fireEvent, render, screen, within } from "@testing-library/react";
import RosterPanel from "@/components/schedule/RosterPanel";
import { fetchRoster } from "@/lib/api/roster";
import {
  resetPanel,
  closeButton,
  renderPanel,
} from "@/__tests__/components/roster/support/panel";
import {
  rosterResponse,
  event,
} from "@/__tests__/components/roster/support/people";

beforeEach(resetPanel);

describe("RosterPanel states", () => {
  test("shows the loading state, then the empty state with its actions", async () => {
    fetchRoster.mockResolvedValue(
      rosterResponse([], { organizerOnRoster: false }),
    );
    render(
      <RosterPanel
        event={event}
        setEvent={jest.fn()}
        getToken={jest.fn().mockResolvedValue("token")}
      />,
    );
    expect(screen.getByText("Loading participants…")).toBeInTheDocument();
    expect(
      await screen.findByRole("heading", { name: "No participants yet" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Add people one at a time or import a list. Nobody is emailed until you invite them.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByLabelText("Search participants"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText("0 people · 0 submitted · 0 not submitted · 2 groups"),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add myself" })).toBeEnabled();

    fireEvent.click(screen.getByRole("button", { name: "Create a group" }));
    expect(
      await screen.findByRole("dialog", { name: "Groups" }),
    ).toBeInTheDocument();
    fireEvent.click(closeButton("Groups", "Close groups"));

    fireEvent.click(
      screen.getByRole("button", { name: "Import a spreadsheet" }),
    );
    expect(await screen.findByTestId("import-wizard")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Close import" }));
    expect(screen.queryByTestId("import-wizard")).not.toBeInTheDocument();

    const empty = screen.getByRole("heading", {
      name: "No participants yet",
    }).parentElement;
    fireEvent.click(
      within(empty).getByRole("button", { name: "+ Add person" }),
    );
    expect(
      await screen.findByRole("dialog", { name: "Add a person" }),
    ).toBeInTheDocument();
  });

  test("keeps a closed event read-only, with the reason on the disabled actions", async () => {
    fetchRoster.mockResolvedValue(rosterResponse([]));
    await renderPanel({ event: { ...event, status: "closed" } });
    expect(
      await screen.findByText("This event does not have any participants."),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Responses are closed, so this list is read-only. Reactivate the event to make changes.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "+ Add person" }),
    ).toBeDisabled();
    expect(screen.getByRole("button", { name: "Import" })).toHaveAttribute(
      "title",
      "Responses are closed, so this list is read-only.",
    );
    expect(
      screen.queryByRole("button", { name: "Email" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Import a spreadsheet" }),
    ).not.toBeInTheDocument();
  });
});
