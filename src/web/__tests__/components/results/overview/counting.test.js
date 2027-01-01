/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import { fireEvent, screen } from "@testing-library/react";
import { ManagedScheduleDrawer } from "@/components/organizer/OrganizerPanels";
import { resetPanel } from "@/__tests__/components/results/support/panel";
import {
  renderDrawer,
  renderDrawerProps,
} from "@/__tests__/components/results/support/drawer";

beforeEach(resetPanel);

test("managed schedule drawer keeps Count them again off while the roster cannot change", () => {
  const onCountIn = jest.fn();
  const countIn = () =>
    screen.getByRole("button", { name: "Count them again" });
  const { rerender } = renderDrawer({
    leftOut: true,
    countInAllowed: false,
    onCountIn,
  });
  expect(screen.getByRole("status")).toHaveTextContent(
    "Temporary Taylor is left out of the results, so their answers don't count.",
  );
  expect(countIn()).toBeDisabled();
  fireEvent.click(countIn());
  expect(onCountIn).not.toHaveBeenCalled();

  // Closed responses lock it too, whatever the roster allows.
  rerender(
    <ManagedScheduleDrawer
      {...renderDrawerProps({ leftOut: true, responsesOpen: false, onCountIn })}
    />,
  );
  expect(countIn()).toBeDisabled();

  rerender(
    <ManagedScheduleDrawer
      {...renderDrawerProps({ leftOut: true, countInAllowed: true, onCountIn })}
    />,
  );
  expect(countIn()).toBeEnabled();
});
