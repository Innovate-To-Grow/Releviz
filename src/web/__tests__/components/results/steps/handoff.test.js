/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { FinalizeScalePanel } from "@/components/schedule/OrganizerScalePanels";
import { confirmFinalMeeting, previewFinalMeeting } from "@/lib/api/events";
import {
  resetPanel,
  recommendation,
  baseEvent,
  getToken,
} from "@/__tests__/components/results/support/panel";
import { emailDialog } from "@/__tests__/components/results/support/email";

beforeEach(resetPanel);

test("finalizing here hands focus to Download calendar; a live finalization never moves focus", async () => {
  const finalMeeting = {
    startsAt: recommendation.startsAt,
    endsAt: recommendation.endsAt,
    channel: "virtual",
    location: "",
    active: true,
  };
  previewFinalMeeting.mockResolvedValue({
    attendance: { availableParticipantTotal: 2 },
    recipientCount: 0,
    email: null,
    sample: null,
  });
  confirmFinalMeeting.mockResolvedValueOnce({
    event: { ...baseEvent, status: "finalized", finalMeeting },
  });
  function StatefulFinalize() {
    const [event, setEvent] = useState(baseEvent);
    return (
      <FinalizeScalePanel
        event={event}
        setEvent={setEvent}
        getToken={getToken}
        selection={recommendation}
      />
    );
  }
  const { unmount } = render(<StatefulFinalize />);
  await screen.findByRole("group", { name: "Attendance review" });
  // The button that opens the email review goes away with the review
  // workspace once the dialog finalizes.
  await userEvent.click(
    screen.getByRole("button", { name: "Finalize meeting" }),
  );
  const dialog = emailDialog("Finalize meeting");
  await userEvent.click(
    within(dialog).getByRole("button", { name: "Continue" }),
  );
  await userEvent.click(
    within(dialog).getByRole("button", { name: "Finalize meeting" }),
  );
  const download = await screen.findByRole("button", {
    name: "Download calendar (.ics)",
  });
  await waitFor(() => expect(download).toHaveFocus());
  expect(document.getElementById("organizer-finalize")).toHaveTextContent(
    "This meeting is finalized. Reactivate the event to choose a different time.",
  );
  unmount();

  // Finalized live, from elsewhere: focus is never moved, whether it rests
  // on the page or on another control.
  const live = render(
    <FinalizeScalePanel
      event={baseEvent}
      setEvent={jest.fn()}
      getToken={getToken}
      selection={recommendation}
    />,
  );
  document.activeElement?.blur();
  live.rerender(
    <FinalizeScalePanel
      event={{ ...baseEvent, status: "finalized", finalMeeting }}
      setEvent={jest.fn()}
      getToken={getToken}
      selection={recommendation}
    />,
  );
  expect(
    screen.getByRole("button", { name: "Download calendar (.ics)" }),
  ).not.toHaveFocus();
  expect(document.body).toHaveFocus();
  live.unmount();

  const { rerender } = render(
    <>
      <button type="button">Elsewhere</button>
      <FinalizeScalePanel
        event={baseEvent}
        setEvent={jest.fn()}
        getToken={getToken}
        selection={recommendation}
      />
    </>,
  );
  const elsewhere = screen.getByRole("button", { name: "Elsewhere" });
  elsewhere.focus();
  rerender(
    <>
      <button type="button">Elsewhere</button>
      <FinalizeScalePanel
        event={{ ...baseEvent, status: "finalized", finalMeeting }}
        setEvent={jest.fn()}
        getToken={getToken}
        selection={recommendation}
      />
    </>,
  );
  expect(
    screen.getByRole("button", { name: "Download calendar (.ics)" }),
  ).toBeInTheDocument();
  expect(elsewhere).toHaveFocus();
});
