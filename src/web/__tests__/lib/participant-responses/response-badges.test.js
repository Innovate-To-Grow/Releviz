import { responseBadge } from "@/lib/roster/participants";
import { person } from "@/__tests__/lib/participants/participant";
describe("response badge", () => {
  test.each([
    ["submitted", { submitted: true }, "submitted", "Submitted"],
    [
      "an organizer-managed person",
      { organizerManaged: true },
      "not-submitted",
      "Not submitted",
    ],
    [
      "the organizer's own row",
      { isOrganizer: true },
      "not-submitted",
      "Not submitted",
    ],
    [
      "a failed delivery",
      { invitationDelivery: "failed", invitationStatus: "sent" },
      "danger",
      "Invite failed",
    ],
    [
      "a queued delivery",
      { invitationDelivery: "queued", invitationStatus: "sent" },
      "info",
      "Sending invite…",
    ],
    [
      "an accepted invitation",
      { invitationStatus: "accepted" },
      "draft",
      "Started",
    ],
    ["a sent invitation", { invitationStatus: "sent" }, "sent", "Invited"],
    ["no invitation yet", {}, "not-sent", "Not invited"],
    [
      "an unknown delivery state",
      { invitationDelivery: undefined },
      "not-sent",
      "Not invited",
    ],
  ])("%s", (_label, overrides, status, label) => {
    expect(responseBadge(person(overrides))).toEqual({ status, label });
  });

  test("an answer beats every invitation state", () => {
    expect(
      responseBadge(
        person({
          submitted: true,
          organizerManaged: true,
          invitationDelivery: "failed",
          invitationStatus: "accepted",
        }),
      ),
    ).toEqual({ status: "submitted", label: "Submitted" });
  });

  test("people nobody invites ignore leftover invitation state", () => {
    const label = { status: "not-submitted", label: "Not submitted" };
    expect(
      responseBadge(
        person({
          organizerManaged: true,
          invitationDelivery: "failed",
          invitationStatus: "accepted",
        }),
      ),
    ).toEqual(label);
    expect(
      responseBadge(
        person({
          isOrganizer: true,
          invitationDelivery: "queued",
          invitationStatus: "sent",
        }),
      ),
    ).toEqual(label);
  });

  test.each([
    ["never invited", {}, "Not submitted"],
    ["sent", { invitationStatus: "sent" }, "Invited"],
    ["accepted", { invitationStatus: "accepted" }, "Started"],
    ["a failed delivery", { invitationDelivery: "failed" }, "Invite failed"],
    ["a queued delivery", { invitationDelivery: "queued" }, "Sending invite…"],
    ["submitted", { submitted: true }, "Submitted"],
  ])(
    "in an open-link event, someone %s reads %s",
    (_label, overrides, label) => {
      expect(responseBadge(person(overrides), { openLink: true }).label).toBe(
        label,
      );
    },
  );

  test("delivery beats the invitation status", () => {
    expect(
      responseBadge(
        person({
          invitationDelivery: "failed",
          invitationStatus: "accepted",
        }),
      ).label,
    ).toBe("Invite failed");
    expect(
      responseBadge(
        person({
          invitationDelivery: "queued",
          invitationStatus: "accepted",
        }),
      ).label,
    ).toBe("Sending invite…");
    expect(
      responseBadge(
        person({ invitationDelivery: "sent", invitationStatus: "accepted" }),
      ).label,
    ).toBe("Started");
  });
});
