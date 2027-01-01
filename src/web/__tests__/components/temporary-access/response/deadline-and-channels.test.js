/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/temporary-access/support/session-mocks";

import "@testing-library/jest-dom";

import { render, screen, waitFor } from "@testing-library/react";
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
  session,
  event,
} from "@/__tests__/components/temporary-access/support/temporary-event";

describe("temporary event access page", () => {
  beforeEach(resetSession);

  afterEach(restoreSession);

  test("locks a response after the deadline and while the event is not active", async () => {
    fetchTempAccessSession.mockResolvedValue(
      session({
        event: { ...event, responseDeadline: "2000-01-01T00:00:00Z" },
      }),
    );
    const { unmount } = render(<TempAccessClient />);
    expect(
      await screen.findByText("The response deadline has passed."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Submit availability" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Paint in-person" }),
    ).toBeDisabled();
    unmount();

    fetchTempAccessSession.mockResolvedValue(
      session({
        event: { ...event, status: "closed", responseDeadline: null },
      }),
    );
    render(<TempAccessClient />);
    expect(
      await screen.findByText(
        "Responses are locked while this event is closed.",
      ),
    ).toBeInTheDocument();
  });

  test("fills both channels of a hybrid response and copies one into the other", async () => {
    const mixedEvent = { ...event, mode: "mixed", slotCount: undefined };
    fetchTempAccessSession.mockResolvedValue(session({ event: mixedEvent }));
    render(<TempAccessClient />);
    expect(
      await screen.findByRole("heading", { name: "Your schedule" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: /group availability/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText("In-Person Availability"),
    ).not.toBeInTheDocument();
    expect(screen.queryByText(/submitted response/)).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Apply to all" }));
    expect(screen.getByTestId("schedule-editor")).toHaveTextContent("1,1");
    expect(screen.getByTestId("virtual-values")).toHaveTextContent("1,1");
    await waitFor(() =>
      expect(updateTempAccessParticipant).toHaveBeenLastCalledWith(
        "ABC123",
        expect.objectContaining({
          availabilityInperson: [1, 1],
          availabilityVirtual: [1, 1],
        }),
      ),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Mark all Busy" }),
    );
    expect(screen.getByTestId("virtual-values")).toHaveTextContent("0,0");
    await userEvent.click(
      screen.getByRole("button", { name: "Paint in-person" }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Paint virtual" }),
    );
    expect(screen.getByTestId("schedule-editor")).toHaveTextContent("1,0");
    expect(screen.getByTestId("virtual-values")).toHaveTextContent("0,1");
    // Painting the same value again is a no-op.
    await userEvent.click(
      screen.getByRole("button", { name: "Paint in-person" }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Copy in-person to virtual" }),
    );
    expect(screen.getByTestId("virtual-values")).toHaveTextContent("1,0");
    await waitFor(() =>
      expect(
        screen.getByText("Draft saved. Submit when you are ready."),
      ).toBeInTheDocument(),
    );
  });
});
