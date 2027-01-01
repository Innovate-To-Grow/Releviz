/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/roster/support/roster-mocks";

import "@testing-library/jest-dom";

import { fireEvent, screen } from "@testing-library/react";
import RosterPanel from "@/components/schedule/RosterPanel";
import { sendReminders } from "@/lib/api/events";
import { fetchRoster } from "@/lib/api/roster";
import {
  resetPanel,
  renderPanel,
  menuItem,
  findToast,
} from "@/__tests__/components/roster/support/panel";
import {
  event,
  rosterResponse,
  participant,
} from "@/__tests__/components/roster/support/people";

beforeEach(resetPanel);

describe("RosterPanel invitations", () => {
  test("keeps reminders off the menu while they are off, and refuses a run the server says is off", async () => {
    sendReminders.mockResolvedValue({
      preview: true,
      wouldEnqueue: 2,
      remindersEnabled: false,
    });
    const { rerender, getToken } = await renderPanel();
    fireEvent.click(await screen.findByRole("button", { name: "Email" }));
    expect(screen.getByRole("menu", { name: "Email" })).toHaveTextContent(
      "Reminders are off",
    );
    expect(menuItem("Send reminders (3)…")).toBeDisabled();
    fireEvent.keyDown(screen.getByRole("menu", { name: "Email" }), {
      key: "Escape",
    });

    // The event on screen says reminders are on, but the preview (the
    // server's word) says they were turned off since.
    rerender(
      <RosterPanel
        event={{ ...event, remindersEnabled: true }}
        setEvent={jest.fn()}
        getToken={getToken}
        onResultsInvalidated={jest.fn()}
        onDeliveryRequestChange={jest.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Email" }));
    fireEvent.click(menuItem("Send reminders (3)…"));
    expect(
      await findToast(
        "Reminders are off for this event, so nobody would be emailed. Turn them on in the event settings first.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(sendReminders).toHaveBeenCalledTimes(1);
    expect(sendReminders).toHaveBeenCalledWith(
      "ROSTER1",
      { preview: true },
      "token",
    );
  });

  test("says reminders are off and lets the reminder confirmation be cancelled", async () => {
    sendReminders.mockResolvedValue({ preview: true, wouldEnqueue: 1 });
    fetchRoster.mockResolvedValue({
      ...rosterResponse([participant()]),
      overall: undefined,
    });
    await renderPanel();
    fireEvent.click(await screen.findByRole("button", { name: "Email" }));
    expect(screen.getByRole("menu", { name: "Email" })).toHaveTextContent(
      "Reminders are off",
    );
    expect(menuItem("Send reminders (0)…")).toBeDisabled();
    expect(
      menuItem("Invite everyone not invited yet (0)…"),
    ).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole("menu", { name: "Email" }), {
      key: "Escape",
    });
  });
});
