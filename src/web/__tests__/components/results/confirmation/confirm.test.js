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
import { previewFinalMeeting, confirmFinalMeeting } from "@/lib/api/events";
import {
  previewEmail,
  emailDialog,
} from "@/__tests__/components/results/support/email";
import {
  render,
  fireEvent,
  act,
  within,
  waitFor,
} from "@testing-library/react";
import { FinalizeScalePanel } from "@/components/schedule/OrganizerScalePanels";
import userEvent from "@testing-library/user-event";
import { renderFinalize } from "@/__tests__/components/results/fixtures/selection";
beforeEach(resetPanel);

test("finalize finalizes the meeting whose confirmation email was reviewed", async () => {
  // The email is asked for at the click: the location it was asked for is the
  // one Finalize sends, and the field waits while that is on its way.
  let answer;
  previewFinalMeeting
    .mockResolvedValueOnce({
      attendance: { availableParticipantTotal: 2 },
      recipientCount: 2,
      email: previewEmail(),
      sample: null,
    })
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          answer = resolve;
        }),
    );
  confirmFinalMeeting.mockResolvedValueOnce({
    event: { ...baseEvent, status: "finalized" },
  });
  render(
    <FinalizeScalePanel
      event={baseEvent}
      setEvent={jest.fn()}
      getToken={getToken}
      selection={recommendation}
    />,
  );
  const location = screen.getByLabelText("Location or meeting link");
  await screen.findByRole("group", { name: "Attendance review" });

  fireEvent.change(location, { target: { value: "Room 1" } });
  await userEvent.click(
    screen.getByRole("button", { name: "Finalize meeting" }),
  );
  expect(location).toBeDisabled();
  expect(screen.getByRole("button", { name: "Preparing…" })).toBeDisabled();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  await act(async () =>
    answer({
      attendance: { availableParticipantTotal: 2 },
      recipientCount: 2,
      email: previewEmail({ text: "Location: Room 1" }),
      sample: null,
    }),
  );
  const dialog = emailDialog("Finalize meeting");
  expect(location).toBeEnabled();
  expect(dialog).toHaveTextContent(
    "2 invited people will receive the confirmation and a calendar invitation.",
  );
  await userEvent.click(
    within(dialog).getByRole("tab", { name: "Plain text" }),
  );
  expect(dialog).toHaveTextContent("Location: Room 1");
  await userEvent.click(
    within(dialog).getByRole("button", { name: "Continue" }),
  );
  await userEvent.click(
    within(dialog).getByRole("button", { name: "Finalize and send 2 emails" }),
  );
  await waitFor(() =>
    expect(confirmFinalMeeting).toHaveBeenCalledWith(
      baseEvent.code,
      {
        startsAt: recommendation.startsAt,
        endsAt: recommendation.endsAt,
        channel: recommendation.channel,
        location: "Room 1",
        expectedVersion: 4,
        idempotencyKey: "request-key",
      },
      "token",
    ),
  );
});

test("finalize reports a confirmation email it could not prepare and lets the organizer click again", async () => {
  const reply = {
    attendance: { availableParticipantTotal: 2 },
    recipientCount: 2,
    email: previewEmail(),
    sample: null,
  };
  previewFinalMeeting
    .mockResolvedValueOnce(reply)
    .mockRejectedValueOnce(new Error("preview unavailable"))
    .mockRejectedValueOnce(new Error(""))
    .mockResolvedValueOnce(reply);
  renderFinalize(recommendation);
  await screen.findByRole("group", { name: "Attendance review" });
  const finalize = screen.getByRole("button", { name: "Finalize meeting" });

  await userEvent.click(finalize);
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "preview unavailable",
  );
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  // The attendance stays; only the email review is missing.
  expect(
    screen.getByRole("group", { name: "Attendance review" }),
  ).toBeInTheDocument();
  expect(finalize).toBeEnabled();

  await userEvent.click(finalize);
  await waitFor(() =>
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Unable to review this meeting time.",
    ),
  );

  await userEvent.click(finalize);
  expect(emailDialog("Finalize meeting")).toBeInTheDocument();
  expect(previewFinalMeeting).toHaveBeenCalledTimes(4);
});
