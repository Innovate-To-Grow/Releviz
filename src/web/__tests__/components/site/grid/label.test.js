/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/site/support/page-mocks";

import "@testing-library/jest-dom";

import { render, screen } from "@testing-library/react";
import ScheduleGrid from "@/components/availability/ScheduleGrid";
import { resetInterface } from "@/__tests__/components/site/support/interface";
import { blockedSlotGroups } from "@/__tests__/components/site/support/blocked-slots";

describe("small UI modules", () => {
  beforeEach(resetInterface);

  test("ScheduleGrid takes an accessible name from ariaLabel without a title", () => {
    const { unmount } = render(
      <ScheduleGrid
        schedule={[0]}
        slotGroups={[blockedSlotGroups()[0]]}
        ariaLabel="Blocked times"
      />,
    );
    expect(
      screen.getByRole("grid", { name: "Blocked times" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("heading")).not.toBeInTheDocument();

    unmount();
    render(
      <ScheduleGrid
        schedule={[0]}
        slotGroups={[blockedSlotGroups()[0]]}
        label="Virtual"
        ariaLabel="Virtual availability"
      />,
    );
    expect(
      screen.getByRole("grid", { name: "Virtual availability" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 4, name: "Virtual" }),
    ).toBeInTheDocument();
  });
});
