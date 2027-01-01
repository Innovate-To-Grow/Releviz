/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import { screen, within } from "@testing-library/react";

import { previewFinalMeeting } from "@/lib/api/events";
import { resetPanel } from "@/__tests__/components/results/support/panel";
import {
  renderFinalize,
  calendarSelection,
} from "@/__tests__/components/results/fixtures/selection";

beforeEach(resetPanel);

test("finalize lists attendance by person behind the count tiles", async () => {
  previewFinalMeeting.mockResolvedValueOnce({
    attendance: {
      availableParticipantTotal: 1,
      partialParticipantTotal: 1,
      unavailableParticipantTotal: 1,
      unansweredParticipantTotal: 1,
      excludedParticipantTotal: 4,
      participants: [
        {
          participantId: "p-1",
          name: "Ada Always",
          status: "available",
          minimumAvailability: 1,
        },
        {
          participantId: "p-2",
          name: "Pat Partly",
          status: "partial",
          minimumAvailability: 0.5,
        },
        {
          participantId: "p-9",
          name: "Sam Sometimes",
          status: "partial",
          minimumAvailability: 0,
        },
        {
          participantId: "p-3",
          name: "Uma Unable",
          status: "unavailable",
          minimumAvailability: 0,
        },
      ],
      unansweredParticipants: [{ participantId: "p-4", name: "Nina Noreply" }],
      excludedParticipants: [
        { participantId: "p-5", name: "Hank Hidden", reason: "hidden" },
        {
          participantId: "p-6",
          name: "Olive Omitted",
          reason: "organizerExcluded",
        },
        {
          participantId: "p-7",
          name: "Ivan Invalid",
          reason: "invalidResponse",
        },
        { participantId: "p-8", name: "Rex Reasonless", reason: "mystery" },
      ],
    },
    recipientCount: 0,
  });
  renderFinalize(calendarSelection);

  const region = await screen.findByRole("region", {
    name: "Attendance by person",
  });
  expect(region).toHaveAttribute("tabindex", "0");
  const table = within(region).getByRole("table", {
    name: "Attendance by person",
  });
  expect(
    within(table)
      .getAllByRole("columnheader")
      .map((cell) => cell.textContent),
  ).toEqual(["Person", "Response", "Availability"]);
  expect(
    within(table)
      .getAllByRole("rowheader")
      .map((header) => [
        header.textContent,
        ...within(header.closest("tr"))
          .getAllByRole("cell")
          .map((cell) => cell.textContent),
      ]),
  ).toEqual([
    ["Ada Always", "Submitted", "Fully available"],
    ["Pat Partly", "Submitted", "Available if needed"],
    ["Sam Sometimes", "Submitted", "Available for part of it"],
    ["Uma Unable", "Submitted", "Not available"],
    ["Nina Noreply", "Not submitted", "—"],
    ["Hank Hidden", "Not included", "Hidden from results"],
    ["Olive Omitted", "Not included", "Excluded by organizer"],
    ["Ivan Invalid", "Not included", "Invalid response"],
    ["Rex Reasonless", "Not included", "mystery"],
  ]);
  // The count tile stays the only element whose whole text is "Available".
  expect(screen.getAllByText("Available", { exact: true })).toHaveLength(1);
  expect(
    within(screen.getByRole("group", { name: "Attendance review" })).getByText(
      "4",
    ),
  ).toBeInTheDocument();
});
