/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FinalizeScalePanel } from "@/components/schedule/OrganizerScalePanels";
import { confirmFinalMeeting, previewFinalMeeting } from "@/lib/api/events";
import {
  resetPanel,
  baseEvent,
  getToken,
  recommendation,
} from "@/__tests__/components/results/support/panel";
import {
  previewEmail,
  emailDialog,
} from "@/__tests__/components/results/support/email";

beforeEach(resetPanel);

test("the finalize dialog is drawn on the page body, outside a sticky ancestor", async () => {
  previewFinalMeeting.mockResolvedValue({
    attendance: { availableParticipantTotal: 1 },
    recipientCount: 1,
    email: previewEmail(),
    sample: null,
  });
  render(
    <div data-testid="sticky-ancestor" style={{ position: "sticky" }}>
      <FinalizeScalePanel
        event={baseEvent}
        setEvent={jest.fn()}
        getToken={getToken}
        selection={recommendation}
      />
    </div>,
  );
  await screen.findByRole("group", { name: "Attendance review" });
  await userEvent.click(
    screen.getByRole("button", { name: "Finalize meeting" }),
  );
  const dialog = emailDialog("Finalize meeting");
  expect(screen.getByTestId("sticky-ancestor")).not.toContainElement(dialog);
  expect(dialog.closest(".app-modal-backdrop").parentElement).toBe(
    document.body,
  );
});

test("a meeting finalized elsewhere closes an open finalize review and hands focus to Download", async () => {
  previewFinalMeeting.mockResolvedValue({
    attendance: { availableParticipantTotal: 1 },
    recipientCount: 1,
    email: previewEmail(),
    sample: null,
  });
  const finalMeeting = {
    startsAt: recommendation.startsAt,
    endsAt: recommendation.endsAt,
    channel: "virtual",
    location: "",
    active: true,
  };
  const { rerender } = render(
    <FinalizeScalePanel
      event={baseEvent}
      setEvent={jest.fn()}
      getToken={getToken}
      selection={recommendation}
    />,
  );
  await screen.findByRole("group", { name: "Attendance review" });
  await userEvent.click(
    screen.getByRole("button", { name: "Finalize meeting" }),
  );
  const dialog = emailDialog("Finalize meeting");
  await userEvent.click(
    within(dialog).getByRole("button", { name: "Continue" }),
  );
  // Another tab finalizes while this review is open.
  rerender(
    <FinalizeScalePanel
      event={{ ...baseEvent, status: "finalized", finalMeeting }}
      setEvent={jest.fn()}
      getToken={getToken}
      selection={recommendation}
    />,
  );
  expect(
    screen.queryByRole("dialog", { name: "Finalize meeting" }),
  ).not.toBeInTheDocument();
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Download calendar (.ics)" }),
    ).toHaveFocus(),
  );
  expect(confirmFinalMeeting).not.toHaveBeenCalled();
});
