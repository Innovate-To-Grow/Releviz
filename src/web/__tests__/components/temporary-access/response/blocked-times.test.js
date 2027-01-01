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
  blockedEvent,
  BLOCKED_NOTE,
} from "@/__tests__/components/temporary-access/support/temporary-event";

describe("temporary event access page", () => {
  beforeEach(resetSession);

  afterEach(restoreSession);

  test("explains organizer-blocked times and never fills them", async () => {
    fetchTempAccessSession.mockResolvedValue(session({ event: blockedEvent }));
    render(<TempAccessClient />);
    expect(
      await screen.findByRole("heading", { name: "Your schedule" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("note")).toHaveTextContent(BLOCKED_NOTE);

    // Both channels fill around the blocked indices.
    await userEvent.click(screen.getByRole("button", { name: "Apply to all" }));
    expect(screen.getByTestId("schedule-editor")).toHaveTextContent("1,0,1,0");
    expect(screen.getByTestId("virtual-values")).toHaveTextContent("1,0,1,0");
    await waitFor(() =>
      expect(updateTempAccessParticipant).toHaveBeenLastCalledWith(
        "ABC123",
        expect.objectContaining({
          availabilityInperson: [1, 0, 1, 0],
          availabilityVirtual: [1, 0, 1, 0],
        }),
      ),
    );

    await userEvent.click(
      screen.getByRole("button", { name: "Mark all Busy" }),
    );
    expect(screen.getByTestId("schedule-editor")).toHaveTextContent("0,0,0,0");
    expect(screen.getByTestId("virtual-values")).toHaveTextContent("0,0,0,0");
  });

  test("omits the blocked-times note when no slot is blocked", async () => {
    render(<TempAccessClient />);
    expect(
      await screen.findByRole("heading", { name: "Your schedule" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("note")).not.toBeInTheDocument();
    expect(screen.queryByText(BLOCKED_NOTE)).not.toBeInTheDocument();
  });
});
