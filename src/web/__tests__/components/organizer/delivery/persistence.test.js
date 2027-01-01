/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/organizer/support/workspace-mocks";

import "@testing-library/jest-dom";

import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { sendReminders } from "@/lib/api/events";
import { resetServer } from "@/__tests__/components/organizer/support/server";
import { event } from "@/__tests__/components/organizer/support/event";
import { renderView } from "@/__tests__/components/organizer/support/workspace";

describe("scaled organizer workspace", () => {
  beforeEach(resetServer);

  test("discards malformed persisted delivery progress", async () => {
    const key = `releviz.delivery-request.${event.code}`;
    window.sessionStorage.setItem(key, "not-json");
    renderView();
    await waitFor(() => expect(window.sessionStorage.getItem(key)).toBeNull());
    expect(
      screen.queryByLabelText("Event delivery progress"),
    ).not.toBeInTheDocument();
  });

  test("clears persisted delivery progress when a reminder run queues no recipients", async () => {
    const key = `releviz.delivery-request.${event.code}`;
    window.sessionStorage.setItem(key, JSON.stringify({ id: "old-request" }));
    // An older preview reply without the reminders flag: the event's own
    // setting stands in for it.
    sendReminders
      .mockResolvedValueOnce({ preview: true, wouldEnqueue: 1 })
      .mockResolvedValueOnce({ recipientCount: 0 });
    renderView(jest.fn(), { ...event, remindersEnabled: true });
    await screen.findByText("Ada Faculty");
    await userEvent.click(screen.getByRole("button", { name: "Email" }));
    await userEvent.click(
      screen.getByRole("menuitem", { name: "Send reminders (1)…" }),
    );
    const review = await screen.findByRole("dialog", {
      name: "Send reminders",
    });
    await userEvent.click(
      within(review).getByRole("button", { name: "Continue" }),
    );
    await userEvent.click(
      within(review).getByRole("button", { name: "Send 1 reminder" }),
    );
    await waitFor(() =>
      expect(sendReminders).toHaveBeenLastCalledWith(
        event.code,
        { idempotencyKey: "request-key" },
        "token",
      ),
    );
    await waitFor(() => expect(window.sessionStorage.getItem(key)).toBeNull());
    expect(await screen.findByText("Queued 0 reminders.")).toBeInTheDocument();
  });
});
