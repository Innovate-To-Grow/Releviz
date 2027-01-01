import {
  UNGROUPED,
  activeRosterFilter,
  buildGroupUpdates,
} from "@/lib/roster/participants";

describe("buildGroupUpdates", () => {
  test("sends only what changed", () => {
    expect(
      buildGroupUpdates(
        { allGroups: false, groupIds: [1, 2] },
        { allGroups: false, groupIds: [2, 3] },
      ),
    ).toEqual({ addGroupIds: [3], removeGroupIds: [1] });
    expect(
      buildGroupUpdates(
        { allGroups: false, groupIds: [1] },
        { allGroups: true, groupIds: [1] },
      ),
    ).toEqual({ allGroups: true });
    expect(
      buildGroupUpdates(
        { allGroups: true, groupIds: [] },
        { allGroups: false, groupIds: [4] },
      ),
    ).toEqual({ addGroupIds: [4], allGroups: false });
  });

  test("is empty when nothing changed and tolerates missing shapes", () => {
    expect(
      buildGroupUpdates(
        { allGroups: false, groupIds: [1] },
        { allGroups: false, groupIds: [1] },
      ),
    ).toEqual({});
    expect(buildGroupUpdates(undefined, undefined)).toEqual({});
    expect(buildGroupUpdates(null, { groupIds: [9] })).toEqual({
      addGroupIds: [9],
    });
  });
});

describe("activeRosterFilter", () => {
  test("keeps only the active filters and trims them", () => {
    expect(
      activeRosterFilter({
        search: " zed ",
        group: "",
        submitted: "false",
        invitationStatus: "",
        included: "",
      }),
    ).toEqual({ search: "zed", submitted: "false" });
    expect(activeRosterFilter({ group: UNGROUPED, included: "true" })).toEqual({
      group: UNGROUPED,
      included: "true",
    });
  });

  test("selects everyone explicitly when nothing is filtered", () => {
    expect(activeRosterFilter()).toEqual({ all: true });
    expect(activeRosterFilter({ search: "  ", submitted: null })).toEqual({
      all: true,
    });
  });
});
