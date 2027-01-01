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
import { previewFinalMeeting } from "@/lib/api/events";
import { FinalizeScalePanel } from "@/components/schedule/OrganizerScalePanels";
import { render, waitFor, act, fireEvent } from "@testing-library/react";
beforeEach(resetPanel);

test("finalize reads the attendance again when the results move on, and drops the reply for results that were left", async () => {
  let answerFirst;
  previewFinalMeeting
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          answerFirst = resolve;
        }),
    )
    .mockResolvedValueOnce({ attendance: { availableParticipantTotal: 5 } });
  const panel = (resultsRevision) => (
    <FinalizeScalePanel
      event={{ ...baseEvent, resultsRevision }}
      setEvent={jest.fn()}
      getToken={getToken}
      selection={recommendation}
    />
  );
  const { rerender } = render(panel(3));
  await waitFor(() => expect(previewFinalMeeting).toHaveBeenCalledTimes(1));
  expect(screen.getByRole("status")).toHaveTextContent("Reviewing attendance…");
  expect(
    screen.getByRole("button", { name: "Finalize meeting" }),
  ).toBeDisabled();

  // The results move on while the first reading is still out: when it comes,
  // it describes results that are gone.
  rerender(panel(4));
  expect(await screen.findByText("5")).toBeInTheDocument();
  await act(async () =>
    answerFirst({ attendance: { availableParticipantTotal: 9 } }),
  );
  expect(screen.queryByText("9")).not.toBeInTheDocument();
  expect(screen.getByText("5")).toBeInTheDocument();
  expect(screen.getByRole("status")).toHaveTextContent(
    "Attendance review is current for this candidate.",
  );
  expect(previewFinalMeeting).toHaveBeenCalledTimes(2);

  // New results after that: the counts on screen are read again, and
  // Finalize waits for them.
  previewFinalMeeting.mockResolvedValueOnce({
    attendance: { availableParticipantTotal: 6 },
  });
  rerender(panel(5));
  expect(screen.getByRole("status")).toHaveTextContent("Reviewing attendance…");
  expect(
    screen.getByRole("button", { name: "Finalize meeting" }),
  ).toBeDisabled();
  expect(await screen.findByText("6")).toBeInTheDocument();
  expect(screen.getByRole("status")).toHaveTextContent(
    "Attendance review is current for this candidate.",
  );
  expect(
    screen.getByRole("button", { name: "Finalize meeting" }),
  ).toBeEnabled();
  expect(previewFinalMeeting).toHaveBeenCalledTimes(3);
});

test("finalize leaves the attendance reading behind when another time is picked", async () => {
  let answerFirst;
  previewFinalMeeting
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          answerFirst = resolve;
        }),
    )
    .mockResolvedValueOnce({ attendance: { availableParticipantTotal: 5 } });
  const other = {
    ...recommendation,
    startsAt: "2026-09-02T09:00:00Z",
    endsAt: "2026-09-02T10:00:00Z",
    label: "Other time",
  };
  const panel = (selection) => (
    <FinalizeScalePanel
      event={baseEvent}
      setEvent={jest.fn()}
      getToken={getToken}
      selection={selection}
    />
  );
  const { rerender } = render(panel(recommendation));
  await waitFor(() => expect(previewFinalMeeting).toHaveBeenCalledTimes(1));

  rerender(panel(other));
  expect(await screen.findByText("5")).toBeInTheDocument();
  await act(async () =>
    answerFirst({ attendance: { availableParticipantTotal: 9 } }),
  );
  expect(screen.queryByText("9")).not.toBeInTheDocument();
  expect(previewFinalMeeting).toHaveBeenLastCalledWith(
    baseEvent.code,
    {
      startsAt: other.startsAt,
      endsAt: other.endsAt,
      channel: other.channel,
    },
    "token",
  );
});

test("finalize keeps the location typed while different times are compared", async () => {
  previewFinalMeeting.mockResolvedValue({
    attendance: { availableParticipantTotal: 1 },
    recipientCount: 0,
  });
  const other = {
    ...recommendation,
    startsAt: "2026-09-02T09:00:00Z",
    endsAt: "2026-09-02T10:00:00Z",
  };
  const panel = (selection, event = baseEvent) => (
    <FinalizeScalePanel
      event={event}
      setEvent={jest.fn()}
      getToken={getToken}
      selection={selection}
    />
  );
  const { rerender } = render(panel(recommendation));
  // Until something is typed the field shows the event's own location.
  expect(screen.getByLabelText("Location or meeting link")).toHaveValue(
    "Room 4",
  );
  rerender(panel(recommendation, { ...baseEvent, location: "Room 5" }));
  expect(screen.getByLabelText("Location or meeting link")).toHaveValue(
    "Room 5",
  );

  fireEvent.change(screen.getByLabelText("Location or meeting link"), {
    target: { value: "Room 7" },
  });
  rerender(panel(other));
  expect(screen.getByLabelText("Location or meeting link")).toHaveValue(
    "Room 7",
  );
  await screen.findByRole("group", { name: "Attendance review" });
});
