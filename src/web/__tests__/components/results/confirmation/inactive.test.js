/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import { screen } from "@testing-library/react";
import {
  resetPanel,
  baseEvent,
  getToken,
  recommendation,
} from "@/__tests__/components/results/support/panel";
import { createRef } from "react";
import { render, within } from "@testing-library/react";
import { FinalizeScalePanel } from "@/components/schedule/OrganizerScalePanels";
import { previewFinalMeeting } from "@/lib/api/events";
beforeEach(resetPanel);

test("finalize empty and inactive states point at the calendar and block finalizing", async () => {
  const headingRef = createRef();
  const { rerender } = render(
    <FinalizeScalePanel
      event={baseEvent}
      setEvent={jest.fn()}
      getToken={getToken}
      selection={null}
      headingRef={headingRef}
    />,
  );
  const block = document.getElementById("organizer-finalize");
  expect(block).toHaveAccessibleName("Finalize");
  expect(headingRef.current).toBe(
    screen.getByRole("heading", { level: 4, name: "Finalize" }),
  );
  expect(block).toHaveTextContent("No time selected yet");
  // Nothing is recommended here, so the empty state points at the calendar
  // only.
  expect(block).toHaveTextContent("Pick a time on the calendar.");
  expect(block).not.toHaveTextContent("recommended times above");
  expect(within(block).queryAllByRole("button")).toHaveLength(0);

  rerender(
    <FinalizeScalePanel
      event={{ ...baseEvent, status: "archived" }}
      setEvent={jest.fn()}
      getToken={getToken}
      selection={recommendation}
      headingRef={headingRef}
    />,
  );
  expect(screen.getByRole("note")).toHaveTextContent("Reactivate this event");
  expect(
    screen.getByRole("button", { name: "Finalize meeting" }),
  ).toBeDisabled();
  // Nothing about the picked time is asked for on an event that can't be
  // finalized.
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
  expect(previewFinalMeeting).not.toHaveBeenCalled();
});
