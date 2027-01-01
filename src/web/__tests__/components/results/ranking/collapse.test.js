/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ResultsSnapshotPanel } from "@/components/schedule/OrganizerScalePanels";
import { fetchEventResults } from "@/lib/api/events";
import {
  resetPanel,
  recommendation,
  baseEvent,
  getToken,
} from "@/__tests__/components/results/support/panel";
import { toggleRecommendedTimes } from "@/__tests__/components/results/fixtures/time-table";

beforeEach(resetPanel);

test("the ranked list is collapsed by default and summarizes the best window", async () => {
  fetchEventResults.mockResolvedValue({
    status: "fresh",
    requestedRevision: 2,
    computedRevision: 2,
    results: {
      recommendations: [
        { ...recommendation, rank: 1, label: "Tue 09:00–10:00" },
        {
          ...recommendation,
          rank: 2,
          label: "Wed 09:00–10:00",
          startsAt: "2026-09-02T09:00:00Z",
          endsAt: "2026-09-02T10:00:00Z",
        },
      ],
    },
  });
  render(
    <ResultsSnapshotPanel
      event={baseEvent}
      setEvent={jest.fn()}
      getToken={getToken}
      onChoose={jest.fn()}
      onSelect={jest.fn()}
    />,
  );
  // The list is a named, collapsed disclosure inside the (collapsed)
  // Finalize step, not a landmark and not a step of its own.
  const rail = document.querySelector("details.organizer-recommended-times");
  const finalize = document.getElementById("organizer-finalize");
  expect(finalize).toContainElement(rail);
  expect(rail).toHaveAttribute("id", "organizer-recommended-times");
  expect(rail).toHaveAttribute(
    "aria-labelledby",
    "organizer-recommended-times-heading",
  );
  expect(
    within(rail.querySelector("summary")).getByRole("heading", {
      level: 5,
      name: "Recommended times",
    }),
  ).toHaveAttribute("id", "organizer-recommended-times-heading");
  expect(
    screen.queryByRole("complementary", { name: "Recommended times" }),
  ).not.toBeInTheDocument();
  expect(rail).not.toHaveAttribute("open");
  expect(finalize).not.toHaveAttribute("open");
  await waitFor(() =>
    expect(rail).toHaveTextContent("2 recommended · best Tue 09:00–10:00"),
  );
  // Finalize's own summary says there is something to choose from.
  expect(finalize.querySelector(":scope > summary")).toHaveTextContent(
    "No time selected yet · 2 recommended",
  );
  // Buttons exist for tests and assistive tech, but are hidden until opened.
  expect(
    within(rail).getAllByRole("button", { name: /choose this time/i }),
  ).toHaveLength(2);
  expect(
    within(rail).getAllByRole("button", { name: /choose this time/i })[0],
  ).not.toBeVisible();
  await toggleRecommendedTimes();
  expect(finalize).toHaveAttribute("open");
  expect(rail).toHaveAttribute("open");
  expect(
    within(rail).getAllByRole("button", { name: /choose this time/i })[0],
  ).toBeVisible();
  // The list comes right after the step's description, then Other times,
  // then the step's content.
  expect(rail.previousElementSibling).toHaveClass(
    "finalize-block__description",
  );
  expect(rail.nextElementSibling).toHaveAttribute(
    "id",
    "organizer-other-times",
  );
  expect(rail.nextElementSibling.nextElementSibling).toHaveClass(
    "finalize-block__body",
  );
  expect(finalize).toHaveTextContent("No time selected yet");
  // This event has no slots at all, so the prompt says why nothing can be
  // picked rather than pointing at the pickers.
  expect(finalize).toHaveTextContent(
    "No upcoming time can start. Edit the event's schedule or unblock times to add one.",
  );

  // Closing Finalize closes the list with it, so reopening Finalize shows
  // the list collapsed again.
  await userEvent.click(finalize.querySelector(":scope > summary"));
  expect(finalize).not.toHaveAttribute("open");
  await waitFor(() => expect(rail).not.toHaveAttribute("open"));
  await userEvent.click(finalize.querySelector(":scope > summary"));
  expect(finalize).toHaveAttribute("open");
  expect(rail).not.toHaveAttribute("open");
});
