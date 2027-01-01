import {
  formatWindowTimes,
  recommendationForWindow,
} from "@/lib/meetingWindows";
import { slot } from "@/__tests__/lib/meeting-windows/fixtures/events";

describe("formatWindowTimes and recommendationForWindow", () => {
  test("names a window by its local times, day offsets included", () => {
    expect(
      formatWindowTimes([
        slot(9, "23:30", "00:00", 0, 1),
        slot(10, "00:00", "00:30", 1, 1),
      ]),
    ).toBe("23:30–00:30 +1d");
    expect(formatWindowTimes([slot(0, "09:00", "09:30")])).toBe("09:00–09:30");
    expect(formatWindowTimes([])).toBe("");
  });

  test("finds the recommendation that is exactly the window", () => {
    const recommended = {
      rank: 1,
      channel: "inperson",
      slotIndices: [1, 2],
      suggestedStartsAt: "2026-08-20T09:30:00Z",
    };
    const window = {
      slotIndices: [1, 2],
      startsAt: "2026-08-20T09:30:00.000Z",
    };
    expect(recommendationForWindow([recommended], "inperson", window)).toBe(
      recommended,
    );
    expect(
      recommendationForWindow([recommended], "virtual", window),
    ).toBeNull();
    expect(
      recommendationForWindow([recommended], "inperson", {
        ...window,
        startsAt: "2026-08-27T09:30:00.000Z",
      }),
    ).toBeNull();
    expect(
      recommendationForWindow([recommended], "inperson", {
        slotIndices: null,
      }),
    ).toBeNull();
    expect(recommendationForWindow(null, "inperson", window)).toBeNull();
  });
});
