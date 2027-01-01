import { UNGROUPED, filterChips } from "@/lib/roster/participants";

describe("filter chips", () => {
  test("lists every active filter with its label", () => {
    expect(
      filterChips({
        search: " zed ",
        group: "Design",
        submitted: "",
        invitationStatus: "failed",
        included: "false",
      }),
    ).toEqual([
      { key: "search", label: "Search: zed" },
      { key: "group", label: "Group: Design" },
      { key: "response", label: "Response: Invite failed" },
      { key: "included", label: "Results: Left out" },
    ]);
  });

  test("names the ungrouped bucket and the other values", () => {
    expect(
      filterChips({
        group: UNGROUPED,
        submitted: false,
        invitationStatus: "",
        included: true,
      }),
    ).toEqual([
      { key: "group", label: "Group: No group" },
      { key: "response", label: "Response: Not submitted" },
      { key: "included", label: "Results: Counted" },
    ]);
  });

  test("ignores blank, unknown and null values", () => {
    expect(filterChips()).toEqual([]);
    expect(
      filterChips({
        search: "  ",
        group: "",
        submitted: null,
        invitationStatus: "bogus",
        included: null,
      }),
    ).toEqual([]);
    expect(filterChips({ included: undefined, submitted: undefined })).toEqual(
      [],
    );
  });
});
