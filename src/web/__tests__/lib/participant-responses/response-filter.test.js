import {
  RESPONSE_FILTER_OPTIONS,
  responseFilterParams,
  responseFilterKey,
} from "@/lib/roster/participants";
import { filterChips } from "@/lib/roster/participants";
describe("response filter", () => {
  test("offers eight options, each a pair of API parameters", () => {
    expect(
      RESPONSE_FILTER_OPTIONS.map(({ key, label, params }) => [
        key,
        label,
        params,
      ]),
    ).toEqual([
      ["", "Any", { submitted: "", invitationStatus: "" }],
      ["submitted", "Submitted", { submitted: "true", invitationStatus: "" }],
      [
        "not_submitted",
        "Not submitted",
        { submitted: "false", invitationStatus: "" },
      ],
      [
        "not_invited",
        "Not invited yet",
        { submitted: "false", invitationStatus: "not_sent" },
      ],
      [
        "sending",
        "Sending invite",
        { submitted: "", invitationStatus: "queued" },
      ],
      [
        "failed",
        "Invite failed",
        { submitted: "", invitationStatus: "failed" },
      ],
      ["invited", "Invited", { submitted: "false", invitationStatus: "sent" }],
      [
        "started",
        "Started",
        { submitted: "false", invitationStatus: "accepted" },
      ],
    ]);
  });

  test.each(RESPONSE_FILTER_OPTIONS.map((option) => [option.key, option]))(
    "option %j round-trips through its parameters",
    (key, option) => {
      expect(responseFilterParams(key)).toEqual(option.params);
      expect(responseFilterKey(option.params)).toBe(key);
    },
  );

  test("params are copies and an unknown key means Any", () => {
    const params = responseFilterParams("failed");
    params.invitationStatus = "sent";
    expect(responseFilterParams("failed").invitationStatus).toBe("failed");
    expect(responseFilterParams("nope")).toEqual({
      submitted: "",
      invitationStatus: "",
    });
    expect(responseFilterParams(undefined)).toEqual({
      submitted: "",
      invitationStatus: "",
    });
  });

  test("sending and failed ignore submitted so the banner count and list agree", () => {
    expect(
      responseFilterKey({ submitted: "true", invitationStatus: "failed" }),
    ).toBe("failed");
    expect(
      responseFilterKey({ submitted: "false", invitationStatus: "failed" }),
    ).toBe("failed");
    expect(
      responseFilterKey({ submitted: "true", invitationStatus: "queued" }),
    ).toBe("sending");
    expect(responseFilterKey({ invitationStatus: "queued" })).toBe("sending");
  });

  test("an invitation state wins over submitted", () => {
    expect(
      responseFilterKey({ submitted: "true", invitationStatus: "not_sent" }),
    ).toBe("not_invited");
    expect(responseFilterKey({ invitationStatus: "sent" })).toBe("invited");
    expect(
      responseFilterKey({ submitted: "true", invitationStatus: "accepted" }),
    ).toBe("started");
  });

  test("falls back to submitted, then Any", () => {
    expect(responseFilterKey({ submitted: "true" })).toBe("submitted");
    expect(responseFilterKey({ submitted: "false" })).toBe("not_submitted");
    expect(responseFilterKey({ submitted: true })).toBe("submitted");
    expect(responseFilterKey({ submitted: false })).toBe("not_submitted");
    expect(responseFilterKey({ invitationStatus: "bogus" })).toBe("");
    expect(responseFilterKey({ submitted: null, invitationStatus: null })).toBe(
      "",
    );
    expect(responseFilterKey()).toBe("");
  });
});

describe("filter chips", () => {
  test("the response filter is one chip whatever the two parameters are", () => {
    const chip = (params) => filterChips(params).map((item) => item.label);
    expect(chip({ submitted: "true" })).toEqual(["Response: Submitted"]);
    expect(chip({ submitted: "false", invitationStatus: "not_sent" })).toEqual([
      "Response: Not invited yet",
    ]);
    expect(chip({ invitationStatus: "queued" })).toEqual([
      "Response: Sending invite",
    ]);
    expect(chip({ submitted: "false", invitationStatus: "sent" })).toEqual([
      "Response: Invited",
    ]);
    expect(chip({ submitted: "false", invitationStatus: "accepted" })).toEqual([
      "Response: Started",
    ]);
    expect(
      filterChips({ submitted: "true", invitationStatus: "failed" }),
    ).toHaveLength(1);
  });
});
