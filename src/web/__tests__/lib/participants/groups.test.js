import {
  groupPanelRows,
  mixedPickerState,
  pickerStateFromRows,
} from "@/lib/roster/participants";

describe("pickerStateFromRows", () => {
  const groups = [
    { id: 1, name: "Design" },
    { id: 2, name: "Sales" },
    { id: 3, name: "Empty" },
  ];

  const rows = [
    { id: "a", groups: [{ id: 1 }], allGroups: false },
    { id: "b", groups: [{ id: 1 }, { id: 2 }], allGroups: true },
  ];

  test("tells all, none and mixed per group with the member counts", () => {
    expect(pickerStateFromRows(rows, groups)).toEqual({
      state: {
        allGroups: "mixed",
        byGroup: { 1: "all", 2: "mixed", 3: "none" },
      },
      counts: { total: 2, allGroups: 1, byGroup: { 1: 2, 2: 1, 3: 0 } },
    });
  });

  test("starts from nothing for no rows and tolerates rows without groups", () => {
    expect(pickerStateFromRows([], groups).state).toEqual({
      allGroups: "none",
      byGroup: { 1: "none", 2: "none", 3: "none" },
    });
    expect(pickerStateFromRows([{ id: "c" }], [groups[0]])).toEqual({
      state: { allGroups: "none", byGroup: { 1: "none" } },
      counts: { total: 1, allGroups: 0, byGroup: { 1: 0 } },
    });
    expect(pickerStateFromRows()).toEqual({
      state: { allGroups: "none", byGroup: {} },
      counts: { total: 0, allGroups: 0, byGroup: {} },
    });
  });

  test("mixedPickerState starts every box mixed", () => {
    expect(mixedPickerState(groups)).toEqual({
      allGroups: "mixed",
      byGroup: { 1: "mixed", 2: "mixed", 3: "mixed" },
    });
    expect(mixedPickerState()).toEqual({ allGroups: "mixed", byGroup: {} });
  });
});

describe("groupPanelRows", () => {
  test("splits the named groups from the ungrouped bucket and counts who is included", () => {
    expect(
      groupPanelRows([
        { id: 1, name: "Design", count: 4, weight: 1, included: true },
        { id: 2, name: "Sales", count: 3, weight: null, included: null },
        { id: 3, name: "Left out", count: 2, weight: 0.5, included: false },
        { id: 4, name: "Empty", count: 0, weight: null, included: null },
        { id: null, name: "", count: 2, weight: 0.5, included: null },
      ]),
    ).toEqual({
      groups: [
        { id: 1, name: "Design", count: 4, weight: 1, includedCount: 4 },
        { id: 2, name: "Sales", count: 3, weight: null, includedCount: null },
        { id: 3, name: "Left out", count: 2, weight: 0.5, includedCount: 0 },
        { id: 4, name: "Empty", count: 0, weight: null, includedCount: 0 },
      ],
      ungrouped: { count: 2, weight: 0.5, includedCount: null },
    });
  });

  test("has an empty bucket without one, and ignores anything that is not a group", () => {
    expect(groupPanelRows([{ id: 1, name: "Design" }, "Design", null])).toEqual(
      {
        groups: [
          { id: 1, name: "Design", count: 0, weight: null, includedCount: 0 },
        ],
        ungrouped: { count: 0, weight: null, includedCount: 0 },
      },
    );
    expect(groupPanelRows()).toEqual({
      groups: [],
      ungrouped: { count: 0, weight: null, includedCount: 0 },
    });
    expect(groupPanelRows("nope").groups).toEqual([]);
  });
});
