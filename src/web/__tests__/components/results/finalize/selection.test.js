/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import { screen, waitFor, within } from "@testing-library/react";

import { previewFinalMeeting } from "@/lib/api/events";
import {
  resetPanel,
  baseEvent,
} from "@/__tests__/components/results/support/panel";
import {
  renderFinalize,
  calendarSelection,
} from "@/__tests__/components/results/fixtures/selection";

beforeEach(resetPanel);

test("finalize describes a custom calendar window with its estimated availability", async () => {
  previewFinalMeeting.mockResolvedValueOnce({
    attendance: { availableParticipantTotal: 3 },
    recipientCount: 0,
  });
  renderFinalize(calendarSelection);

  expect(screen.getByText("2026-09-01 09:00–10:00")).toBeInTheDocument();
  expect(screen.getByText("Custom window")).toBeInTheDocument();
  expect(screen.queryByText(/Recommended #/)).not.toBeInTheDocument();
  expect(screen.getByText("In person")).toBeInTheDocument();
  expect(
    screen.getByText(
      "Up to 75% weighted · 70% unweighted across this window (its lowest slot; people must be free for all of it).",
    ),
  ).toBeInTheDocument();
  expect(
    screen.queryByText(
      "The suggested date has passed; this uses the next occurrence.",
    ),
  ).not.toBeInTheDocument();
  // The step's summary names the time too; the candidate spells it out.
  const candidate = within(document.querySelector(".final-candidate"));
  expect(candidate.getByText(/9:00 AM/)).toBeInTheDocument();
  expect(candidate.getByText(/\(UTC\)/)).toBeInTheDocument();
  expect(
    document.querySelector("#organizer-finalize > summary"),
  ).toHaveTextContent(/Selected · .*9:00 AM/);

  // The calendar window's instants are sent verbatim, as soon as it is
  // picked: the attendance is asked for before any location is.
  await waitFor(() =>
    expect(previewFinalMeeting).toHaveBeenCalledWith(
      baseEvent.code,
      {
        startsAt: "2026-09-01T09:00:00Z",
        endsAt: "2026-09-01T10:00:00Z",
        channel: "inperson",
      },
      "token",
    ),
  );
  expect(previewFinalMeeting).toHaveBeenCalledTimes(1);
  expect(await screen.findByText("3")).toBeInTheDocument();
  // A count-only payload draws the tiles without a per-person table.
  expect(screen.queryByRole("table")).toBeNull();
});
