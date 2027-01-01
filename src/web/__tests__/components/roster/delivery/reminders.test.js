/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/roster/support/roster-mocks";

import "@testing-library/jest-dom";

import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { sendReminders } from "@/lib/api/events";
import { sendRosterInvitations } from "@/lib/api/roster";
import {
  resetPanel,
  renderPanel,
  menuItem,
  findToast,
} from "@/__tests__/components/roster/support/panel";
import {
  mockReminderPreviews,
  confirmEmail,
} from "@/__tests__/components/roster/support/email";
import { event } from "@/__tests__/components/roster/support/people";

beforeEach(resetPanel);

describe("RosterPanel invitations", () => {
  test("invites everyone not invited yet and sends reminders after a preview", async () => {
    const onDeliveryRequestChange = jest.fn();
    mockReminderPreviews();
    await renderPanel({
      onDeliveryRequestChange,
      event: {
        ...event,
        remindersEnabled: true,
        responseDeadline: "2999-01-02T00:00:00Z",
      },
    });
    fireEvent.click(await screen.findByRole("button", { name: "Email" }));
    const menu = screen.getByRole("menu", { name: "Email" });
    expect(menu).toHaveTextContent("Next automatic reminder:");
    fireEvent.click(menuItem("Invite everyone not invited yet (1)…"));
    const dialog = await screen.findByRole("dialog", {
      name: "Send invitations",
    });
    await within(dialog).findByText("1 will get an invitation now");
    expect(sendRosterInvitations).toHaveBeenCalledWith(
      "ROSTER1",
      {
        filter: { invitationStatus: "not_sent" },
        preview: true,
        resend: false,
      },
      "token",
    );
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));

    fireEvent.click(screen.getByRole("button", { name: "Email" }));
    fireEvent.click(menuItem("Send reminders (3)…"));
    const reminder = await screen.findByRole("dialog", {
      name: "Send reminders",
    });
    expect(sendReminders).toHaveBeenCalledWith(
      "ROSTER1",
      { preview: true },
      "token",
    );
    expect(
      within(reminder)
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual([
      "3 invited people who haven't submitted will get a reminder",
      "1 was already reminded for this deadline and is skipped",
    ]);
    expect(reminder).toHaveTextContent(
      "People never invited, people without an email, and you are skipped.",
    );
    expect(reminder).toHaveTextContent("Reminder: Roster drawer");
    expect(reminder).toHaveTextContent(
      "Shown for temp@example.com. Each person gets their own private link.",
    );
    fireEvent.click(within(reminder).getByRole("button", { name: "Continue" }));
    expect(
      within(reminder).getByRole("heading", {
        name: "Remind 3 invited people who haven't submitted?",
      }),
    ).toHaveFocus();
    expect(sendReminders).toHaveBeenCalledTimes(1);
    fireEvent.click(
      within(reminder).getByRole("button", { name: "Send 3 reminders" }),
    );
    await waitFor(() =>
      expect(sendReminders).toHaveBeenLastCalledWith(
        "ROSTER1",
        { idempotencyKey: "roster-key" },
        "token",
      ),
    );
    // The toast counts the reminders queued, as the dialog did, and the
    // people it skipped, not everyone on the run's request.
    expect(
      await findToast("Queued 3 reminders. Skipped 1 already reminded."),
    ).toBeInTheDocument();
    expect(onDeliveryRequestChange).toHaveBeenCalledWith(
      expect.objectContaining({ id: "reminder-1", operation: "reminder" }),
    );
    expect(
      screen.queryByRole("dialog", { name: "Send reminders" }),
    ).not.toBeInTheDocument();

    // A failed preview is a toast.
    fireEvent.click(screen.getByRole("button", { name: "Email" }));
    fireEvent.click(menuItem("Send reminders (3)…"));
    expect(
      await findToast("Unable to check who can be reminded."),
    ).toBeInTheDocument();

    // A failed send stays on the confirmation with its error, and Cancel
    // is there once back on the review.
    fireEvent.click(screen.getByRole("button", { name: "Email" }));
    fireEvent.click(menuItem("Send reminders (3)…"));
    let single = await screen.findByRole("dialog", { name: "Send reminders" });
    expect(single).toHaveTextContent(
      "1 invited person who hasn't submitted will get a reminder",
    );
    confirmEmail(single, "Send 1 reminder");
    expect(await within(single).findByRole("alert")).toHaveTextContent(
      "Reminders failed",
    );
    expect(
      within(single).getByRole("heading", {
        name: "Remind 1 invited person who hasn't submitted?",
      }),
    ).toBeInTheDocument();
    fireEvent.click(
      within(single).getByRole("button", { name: "Send 1 reminder" }),
    );
    expect(await within(single).findByRole("alert")).toHaveTextContent(
      "Unable to queue reminders.",
    );
    fireEvent.click(within(single).getByRole("button", { name: "Back" }));
    fireEvent.click(within(single).getByRole("button", { name: "Cancel" }));
    expect(
      screen.queryByRole("dialog", { name: "Send reminders" }),
    ).not.toBeInTheDocument();

    // Everyone already reminded: nothing to send.
    fireEvent.click(screen.getByRole("button", { name: "Email" }));
    fireEvent.click(menuItem("Send reminders (3)…"));
    single = await screen.findByRole("dialog", { name: "Send reminders" });
    expect(single).toHaveTextContent("Nobody needs a reminder right now.");
    expect(
      within(single).getByRole("button", { name: "Continue" }),
    ).toBeDisabled();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(
      screen.queryByRole("dialog", { name: "Send reminders" }),
    ).not.toBeInTheDocument();
  });
});
