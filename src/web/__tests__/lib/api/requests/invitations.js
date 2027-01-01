import {
  fetchDeliveryRequest,
  fetchInvitations,
  markInvitationOpened,
  sendInvitations,
  sendReminders,
  retryDeliveryRequest,
} from "@/lib/api/events";

export async function exerciseInvitationApi() {
  await fetchInvitations("ABC 123", "tok");
  await markInvitationOpened("ABC 123", "invitation-token");
  await sendInvitations(
    "ABC 123",
    {
      emails: ["a@example.com"],
      message: "Join",
      idempotencyKey: "invite-key",
    },
    "tok",
  );
  await sendReminders("ABC 123", { idempotencyKey: "reminder-key" }, "tok");
  await fetchDeliveryRequest("delivery 1", "tok");
  await retryDeliveryRequest("delivery 1", "tok");
}

export function expectDeliveryRequests(urls) {
  expect(urls).toContain("/events/invitations?code=ABC%20123");
  expect(global.fetch).toHaveBeenCalledWith(
    "/events/invitations/open",
    expect.objectContaining({
      method: "POST",
      keepalive: true,
      skipAuthRefresh: true,
      body: JSON.stringify({
        code: "ABC 123",
        token: "invitation-token",
      }),
    }),
  );
  expect(urls).toContain("/events/reminders?code=ABC%20123");
  expect(urls).toContain("/events/delivery-requests/delivery%201");
}

export function expectInvitationsAndReminders() {
  expect(global.fetch).toHaveBeenCalledWith(
    "/events/invitations?code=ABC%20123",
    expect.objectContaining({
      body: JSON.stringify({
        emails: ["a@example.com"],
        message: "Join",
        idempotencyKey: "invite-key",
      }),
    }),
  );
  expect(global.fetch).toHaveBeenCalledWith(
    "/events/reminders?code=ABC%20123",
    expect.objectContaining({
      body: JSON.stringify({ idempotencyKey: "reminder-key" }),
    }),
  );
}
