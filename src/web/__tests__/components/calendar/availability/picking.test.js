/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import userEvent from "@testing-library/user-event";
import {
  resetCalendar,
  renderCalendar,
  cell,
} from "@/__tests__/components/calendar/support/calendar";
import { recommendation } from "@/__tests__/components/calendar/support/calendar-events";

describe("MeetingCalendar", () => {
  beforeEach(resetCalendar);

  test("selects a meeting window starting at the clicked cell", async () => {
    const { onSelect } = renderCalendar();

    expect(cell(0)).toHaveAttribute("data-state", "startable");
    expect(cell(0)).not.toHaveAttribute("aria-disabled");
    expect(cell(0)).toHaveAttribute(
      "aria-label",
      expect.stringContaining(
        "Mon, Sep 14, 9:00 AM – 9:30 AM. Free in this slot: weighted 50%, unweighted 45% of 12 responses. Starts a 60-minute window 9:00 AM – 10:00 AM.",
      ),
    );

    await userEvent.click(cell(0));

    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith({
      channel: "inperson",
      startsAt: "2026-09-14T09:00:00.000Z",
      endsAt: "2026-09-14T10:00:00.000Z",
      slotIndices: [0, 1],
      groupKey: "weekday:1",
      label: "Mon 09:00–10:00",
      dateLabel: expect.stringContaining("Sep 14, 2026"),
      source: "calendar",
      recommendation: null,
      rescheduled: false,
      metrics: expect.objectContaining({
        exact: false,
        weighted: 0.5,
        unweighted: 0.45,
      }),
    });

    await userEvent.click(cell(1));

    expect(onSelect).toHaveBeenCalledTimes(2);
    expect(onSelect).toHaveBeenLastCalledWith(
      expect.objectContaining({
        channel: "inperson",
        startsAt: "2026-09-14T09:30:00.000Z",
        endsAt: "2026-09-14T10:30:00.000Z",
        slotIndices: [1, 2],
        groupKey: "weekday:1",
        label: "Mon 09:30–10:30",
        source: "calendar",
        recommendation,
        metrics: expect.objectContaining({
          exact: true,
          rank: 1,
          weighted: 0.83,
          unweighted: 0.8,
          fullyAvailableParticipantTotal: 9,
        }),
      }),
    );
    expect(cell(1)).toHaveAttribute(
      "aria-label",
      expect.stringContaining("Inside recommended time #1."),
    );
  });
});
