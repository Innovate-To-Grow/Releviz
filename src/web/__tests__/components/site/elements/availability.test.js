/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/site/support/page-mocks";

import "@testing-library/jest-dom";

import { fireEvent, render, screen } from "@testing-library/react";
import {
  AVAILABILITY_CHOICES,
  AvailabilityChoice,
  AvailabilityLegend,
  AvailabilitySwatch,
  availabilityKey,
  availabilityLabel,
  startingAvailabilityValue,
  startingBrushValue,
} from "@/components/availability/Availability";
import { resetHeader } from "@/__tests__/components/site/support/header";

describe("role-aware headers", () => {
  beforeEach(resetHeader);

  test("Availability helpers and controls cover every level", () => {
    expect(availabilityKey(undefined)).toBe("busy");
    expect(availabilityKey("abc")).toBe("busy");
    expect(availabilityKey(0.5)).toBe("partial");
    expect(availabilityKey(2)).toBe("free");
    expect(availabilityLabel(1)).toBe("Available");
    expect(availabilityLabel(0.25)).toBe("If needed");
    expect(AVAILABILITY_CHOICES.map((choice) => choice.value)).toEqual([
      0, 0.5, 1,
    ]);

    // Slots start at the organizer's chosen level and the brush pre-selects
    // the opposite. A payload without the setting comes from an API that
    // still seeds every schedule Busy, so it reads as a Busy start.
    expect(startingAvailabilityValue(undefined)).toBe(0);
    expect(startingAvailabilityValue({})).toBe(0);
    expect(
      startingAvailabilityValue({ startingAvailability: "available" }),
    ).toBe(1);
    expect(startingAvailabilityValue({ startingAvailability: "busy" })).toBe(0);
    expect(startingBrushValue(undefined)).toBe(1);
    expect(startingBrushValue({ startingAvailability: "available" })).toBe(0);
    expect(startingBrushValue({ startingAvailability: "busy" })).toBe(1);

    const { container, rerender } = render(
      <AvailabilitySwatch level="free" virtual />,
    );
    expect(container.firstChild).toHaveClass(
      "availability-swatch--free",
      "availability-swatch--virtual",
    );
    expect(container.firstChild).toHaveTextContent("✓");
    rerender(<AvailabilitySwatch level="partial" />);
    expect(container.firstChild).toHaveTextContent("◐");
    rerender(<AvailabilitySwatch />);
    expect(container.firstChild).toHaveTextContent("");
    rerender(<AvailabilitySwatch level="blocked" />);
    expect(container.firstChild).toHaveClass("availability-swatch--blocked");
    expect(container.firstChild).toHaveTextContent("");
    rerender(<AvailabilitySwatch level="blocked-paint" />);
    expect(container.firstChild).toHaveClass(
      "availability-swatch--blocked-paint",
    );
    expect(container.firstChild).toHaveTextContent("✕");

    rerender(<AvailabilityLegend channels="both" showValues />);
    const legend = screen.getByRole("list", { name: "Availability legend" });
    expect(legend).toHaveTextContent(
      "Left swatch: in person · right swatch: virtual",
    );
    expect(legend).toHaveTextContent("(0.5)");
    expect(
      legend.querySelectorAll(".availability-swatch--virtual"),
    ).toHaveLength(3);
    expect(legend).not.toHaveTextContent("Blocked");
    rerender(<AvailabilityLegend virtual className="extra" />);
    expect(screen.getByRole("list")).toHaveClass("extra");
    expect(
      screen
        .getByRole("list")
        .querySelectorAll(".availability-swatch--virtual"),
    ).toHaveLength(3);
    expect(screen.queryByText("(0.5)")).not.toBeInTheDocument();

    // `hasBlocked` appends the organizer-blocked item after the three levels.
    rerender(<AvailabilityLegend hasBlocked />);
    let items = screen
      .getByRole("list", { name: "Availability legend" })
      .querySelectorAll(".availability-legend__item");
    expect(items).toHaveLength(4);
    expect(items[3]).toHaveTextContent("Blocked");
    expect(
      items[3].querySelector(".availability-swatch--blocked"),
    ).toBeInTheDocument();
    // `blockedOnly` lists nothing but that item, even for both channels.
    rerender(<AvailabilityLegend channels="both" hasBlocked blockedOnly />);
    items = screen
      .getByRole("list", { name: "Availability legend" })
      .querySelectorAll(".availability-legend__item");
    expect(items).toHaveLength(1);
    expect(items[0]).toHaveTextContent("Blocked");
    expect(screen.queryByText("Busy")).not.toBeInTheDocument();
    expect(screen.queryByText(/Left swatch/)).not.toBeInTheDocument();
    rerender(<AvailabilityLegend blockedOnly />);
    expect(
      screen.getByRole("list", { name: "Availability legend" }),
    ).toHaveTextContent("Blocked");
    expect(screen.queryByText("Available")).not.toBeInTheDocument();

    const onChange = jest.fn();
    rerender(
      <AvailabilityChoice value={0.5} onChange={onChange} size="sm" virtual />,
    );
    const group = screen.getByRole("group", { name: "Availability status" });
    expect(group).toHaveClass("btn-group-sm");
    expect(screen.getByRole("button", { name: "If needed" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    fireEvent.click(screen.getByRole("button", { name: "Available" }));
    expect(onChange).toHaveBeenCalledWith(1);
    rerender(
      <AvailabilityChoice
        value={0}
        onChange={onChange}
        disabled
        label="Paint"
      />,
    );
    expect(screen.getByRole("group", { name: "Paint" })).not.toHaveClass(
      "btn-group-sm",
    );
    expect(screen.getByRole("button", { name: "Busy" })).toBeDisabled();
  });
});
