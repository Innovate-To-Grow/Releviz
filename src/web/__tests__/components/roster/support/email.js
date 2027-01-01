import { fireEvent, within } from "@testing-library/react";
import { sendReminders } from "@/lib/api/events";
import { sendRosterInvitations } from "@/lib/api/roster";

// A preview payload as the API renders it for one recipient.

export function invitationEmail(to, overrides = {}) {
  return {
    from: "noreply@releviz.local",
    replyTo: "",
    to,
    subject: "You're invited to Roster drawer",
    html: "<!doctype html><p>Pick your times</p>",
    text: "Pick your times",
    attachments: [],
    ...overrides,
  };
}

// Reviews the open send dialog and confirms it: Continue, then the send.

export function confirmEmail(dialog, sendLabel) {
  fireEvent.click(within(dialog).getByRole("button", { name: "Continue" }));
  fireEvent.click(within(dialog).getByRole("button", { name: sendLabel }));
}

export function mockReminderPreviews() {
  sendRosterInvitations.mockResolvedValue({
    requestedCount: 1,
    willSend: 1,
    skipped: {},
  });
  sendReminders
    .mockResolvedValueOnce({
      preview: true,
      eligible: 4,
      alreadyReminded: 1,
      wouldEnqueue: 3,
      email: invitationEmail("temp@example.com", {
        subject: "Reminder: Roster drawer",
      }),
      sample: { name: "", email: "temp@example.com" },
    })
    // The run's request also lists the job of the person reminded
    // earlier (`recipientCount` 4), but only 3 new reminders go out.
    .mockResolvedValueOnce({
      deliveryRequestId: "reminder-1",
      recipientCount: 4,
      enqueued: 3,
      deduplicated: 1,
      delivery: { total: 4, pending: 3, sent: 1 },
    })
    .mockRejectedValueOnce(new Error(""))
    .mockResolvedValueOnce({
      preview: true,
      eligible: 1,
      alreadyReminded: 0,
      wouldEnqueue: 1,
      email: invitationEmail("Temp Person <temp@example.com>"),
      sample: { name: "Temp Person", email: "temp@example.com" },
    })
    .mockRejectedValueOnce(new Error("Reminders failed"))
    .mockRejectedValueOnce(new Error(""))
    .mockResolvedValueOnce({
      preview: true,
      eligible: 2,
      alreadyReminded: 2,
      wouldEnqueue: 0,
      email: invitationEmail("Temp Person <temp@example.com>"),
      sample: { name: "Temp Person", email: "temp@example.com" },
    });
}
