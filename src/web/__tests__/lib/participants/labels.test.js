import {
  accountLine,
  contactLine,
  describeSelection,
  formatWeight,
  invitationBadge,
  peopleCount,
} from "@/lib/roster/participants";
import { person } from "@/__tests__/lib/participants/participant";

describe("badges", () => {
  test("invitation badge follows the delivery state before the status", () => {
    expect(invitationBadge(person({ isOrganizer: true }))).toEqual({
      status: "neutral",
      label: "—",
      plain: true,
    });
    expect(invitationBadge(person({ organizerManaged: true }))).toEqual({
      status: "neutral",
      label: "No email",
      plain: true,
    });
    expect(
      invitationBadge(
        person({ invitationDelivery: "failed", invitationStatus: "sent" }),
      ),
    ).toEqual({ status: "danger", label: "Failed" });
    expect(invitationBadge(person({ invitationDelivery: "queued" }))).toEqual({
      status: "info",
      label: "Sending…",
    });
    expect(invitationBadge(person({ invitationStatus: "accepted" }))).toEqual({
      status: "accepted",
      label: "Accepted",
    });
    expect(invitationBadge(person({ invitationStatus: "sent" }))).toEqual({
      status: "sent",
      label: "Sent",
    });
    expect(invitationBadge(person())).toEqual({
      status: "not-sent",
      label: "Not sent",
    });
    expect(invitationBadge(person({ invitationDelivery: undefined }))).toEqual({
      status: "not-sent",
      label: "Not sent",
    });
  });
});

describe("sentences", () => {
  test("account line", () => {
    expect(accountLine(person({ isOrganizer: true }))).toBe("Your own row.");
    expect(accountLine(person({ organizerManaged: true }))).toBe(
      "No email of their own. You enter their schedule.",
    );
    expect(accountLine(person())).toBe(
      "Invited by email. Signs in with their link, no account.",
    );
    expect(accountLine(person({ accountAccess: "full" }))).toBe(
      "Has a Releviz account. You can enter their schedule until they answer themselves.",
    );
    expect(
      accountLine(
        person({ accountAccess: "full", canOrganizerEditAvailability: false }),
      ),
    ).toBe("Answers with their own account.");
  });

  test("contact line never shows the filing address of a no-email row", () => {
    expect(contactLine(person({ organizerManaged: true }))).toEqual({
      text: "No email · you enter their schedule",
      tags: [],
    });
    expect(contactLine(person({ isOrganizer: true }))).toEqual({
      text: "From your account",
      tags: [],
    });
    expect(contactLine(person({ phone: "+1 555 0100" }))).toEqual({
      text: "ada@example.com · +1 555 0100",
      tags: [],
    });
    expect(contactLine(person({ phone: "  " })).text).toBe("ada@example.com");
    expect(contactLine(person({ email: "", phone: "555" })).text).toBe("555");
  });

  test("contact line tags exceptions only", () => {
    expect(contactLine(person({ weight: 0.5, included: false })).tags).toEqual([
      "Weight 0.5",
      "Left out of results",
    ]);
    expect(contactLine(person({ weight: undefined })).tags).toEqual([]);
    expect(contactLine(person({ weight: 0 })).tags).toEqual(["Weight 0"]);
  });

  test("formatWeight trims trailing zeros", () => {
    expect(formatWeight(0.5)).toBe("0.5");
    expect(formatWeight("0.250")).toBe("0.25");
    expect(formatWeight(1)).toBe("1");
    expect(formatWeight(0.1 + 0.2)).toBe("0.3");
    expect(formatWeight("x")).toBe("");
  });

  test("describeSelection", () => {
    expect(describeSelection({ count: 3 })).toBe("3 selected");
    expect(describeSelection({ count: 3, mode: "page", notOnPage: 0 })).toBe(
      "3 selected",
    );
    expect(describeSelection({ count: 8, mode: "page", notOnPage: 5 })).toBe(
      "8 selected · 5 not on this page",
    );
    expect(describeSelection({ count: 40, mode: "all", notOnPage: 5 })).toBe(
      "40 selected · everyone matching the filter",
    );
  });

  test("peopleCount", () => {
    expect(peopleCount(1)).toBe("1 person");
    expect(peopleCount(0)).toBe("0 people");
    expect(peopleCount(4)).toBe("4 people");
  });
});
