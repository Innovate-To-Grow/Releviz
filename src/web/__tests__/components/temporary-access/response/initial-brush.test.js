/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/temporary-access/support/session-mocks";

import "@testing-library/jest-dom";

import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import TempAccessClient from "@/app/temp-access/TempAccessClient";
import {
  fetchTempAccessSession,
  updateTempAccessParticipant,
} from "@/lib/api/tempAccess";
import {
  resetSession,
  restoreSession,
} from "@/__tests__/components/temporary-access/support/session";
import {
  event,
  session,
  participant,
} from "@/__tests__/components/temporary-access/support/temporary-event";

describe("temporary event access page", () => {
  beforeEach(resetSession);

  afterEach(restoreSession);

  test("an Available start pre-selects Busy, explains the flow, and offers Mark all Available", async () => {
    const availableStart = { ...event, startingAvailability: "available" };
    fetchTempAccessSession.mockResolvedValue(
      session({
        event: availableStart,
        participant: participant({
          availabilityInperson: [1, 1],
          availabilityVirtual: [1, 1],
        }),
      }),
    );
    render(<TempAccessClient />);
    expect(
      await screen.findByRole("heading", { name: "Your schedule" }),
    ).toBeInTheDocument();

    const choices = screen.getByRole("group", { name: "Availability status" });
    expect(
      within(choices).getByRole("button", { name: "Busy" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      within(choices).getByRole("button", { name: "Available" }),
    ).toHaveAttribute("aria-pressed", "false");
    expect(
      screen.getByText(
        "Every time starts as Available. Paint Busy over the times that do not work for you.",
      ),
    ).toBeInTheDocument();
    // The legacy instruction would contradict the pre-selected Busy brush.
    expect(
      screen.queryByText(
        "Choose a status, then click or drag across the times that work for you.",
      ),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Mark all Busy" }),
    ).not.toBeInTheDocument();

    // The pre-selected Busy brush paints 0 over the Available default.
    await userEvent.click(
      screen.getByRole("button", { name: "Paint in-person" }),
    );
    expect(screen.getByTestId("schedule-editor")).toHaveTextContent("0,1");
    await waitFor(() =>
      expect(updateTempAccessParticipant).toHaveBeenLastCalledWith(
        "ABC123",
        expect.objectContaining({ availabilityInperson: [0, 1] }),
      ),
    );

    await userEvent.click(
      screen.getByRole("button", { name: "Mark all Available" }),
    );
    expect(screen.getByTestId("schedule-editor")).toHaveTextContent("1,1");
    await waitFor(() =>
      expect(updateTempAccessParticipant).toHaveBeenLastCalledWith(
        "ABC123",
        expect.objectContaining({ availabilityInperson: [1, 1] }),
      ),
    );
  });

  test("a Busy start keeps the Available brush and hides the Available-start hint", async () => {
    render(<TempAccessClient />);
    expect(
      await screen.findByRole("heading", { name: "Your schedule" }),
    ).toBeInTheDocument();
    const choices = screen.getByRole("group", { name: "Availability status" });
    expect(
      within(choices).getByRole("button", { name: "Available" }),
    ).toHaveAttribute("aria-pressed", "true");
    expect(
      screen.getByRole("button", { name: "Mark all Busy" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Every time starts as Available/),
    ).not.toBeInTheDocument();
  });
});
