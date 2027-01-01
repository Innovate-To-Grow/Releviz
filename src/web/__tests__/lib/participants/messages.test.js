import {
  countsLine,
  invitationToast,
  reminderNextAt,
} from "@/lib/roster/participants";

describe("invitationToast", () => {
  test("counts the queued invitations and the skips that happened", () => {
    expect(invitationToast({ queuedCount: 1 })).toBe("Queued 1 invitation.");
    expect(
      invitationToast({
        queuedCount: 3,
        skipped: { alreadyInvited: 2, noEmail: 1, organizer: 1 },
      }),
    ).toBe(
      "Queued 3 invitations. Skipped 2 already invited and 1 without an email.",
    );
    expect(invitationToast({ queuedCount: 0, skipped: { noEmail: 4 } })).toBe(
      "Queued 0 invitations. Skipped 4 without an email.",
    );
    expect(
      invitationToast({ queuedCount: 2, skipped: { alreadyInvited: 1 } }),
    ).toBe("Queued 2 invitations. Skipped 1 already invited.");
    expect(invitationToast()).toBe("Queued 0 invitations.");
  });
});

describe("reminderNextAt", () => {
  const now = Date.parse("2026-09-01T00:00:00Z");

  const event = {
    status: "active",
    remindersEnabled: true,
    responseDeadline: "2026-09-10T12:00:00Z",
    reminderHoursBefore: 24,
  };

  test("is the reminder lead time before the deadline while it lies ahead", () => {
    expect(reminderNextAt(event, now)).toBe("2026-09-09T12:00:00.000Z");
  });

  test("is null when reminders are off, the event is not active, or it has passed", () => {
    expect(
      reminderNextAt({ ...event, remindersEnabled: false }, now),
    ).toBeNull();
    expect(reminderNextAt({ ...event, status: "closed" }, now)).toBeNull();
    expect(
      reminderNextAt({ ...event, responseDeadline: null }, now),
    ).toBeNull();
    expect(
      reminderNextAt(event, Date.parse("2026-09-09T13:00:00Z")),
    ).toBeNull();
    expect(
      reminderNextAt({ ...event, responseDeadline: "soon" }, now),
    ).toBeNull();
    expect(
      reminderNextAt({ ...event, reminderHoursBefore: "many" }, now),
    ).toBeNull();
    expect(reminderNextAt(null, now)).toBeNull();
  });
});

describe("countsLine", () => {
  test("reads people, responses and groups with singulars", () => {
    expect(
      countsLine({ total: 1, submitted: 1, notSubmitted: 0, groups: 1 }),
    ).toBe("1 person · 1 submitted · 0 not submitted · 1 group");
    expect(
      countsLine({ total: 12, submitted: 3, notSubmitted: 9, groups: 0 }),
    ).toBe("12 people · 3 submitted · 9 not submitted · 0 groups");
    expect(countsLine()).toBe(
      "0 people · 0 submitted · 0 not submitted · 0 groups",
    );
  });

  test("says how many of everyone are shown while filtering", () => {
    expect(
      countsLine({
        total: 12,
        shown: 4,
        submitted: 3,
        notSubmitted: 9,
        groups: 2,
        filtering: true,
      }),
    ).toBe("Showing 4 of 12 people · 3 submitted · 9 not submitted · 2 groups");
  });
});
