/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { FinalizeScalePanel } from "@/components/schedule/OrganizerScalePanels";
import { previewFinalMeeting } from "@/lib/api/events";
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

test("finalize reads one confirmation recipient in the singular", async () => {
  previewFinalMeeting.mockResolvedValue({
    attendance: { availableParticipantTotal: 1 },
    recipientCount: 1,
    email: previewEmail(),
    sample: null,
  });
  render(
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
  expect(dialog).toHaveTextContent(
    "1 invited person will receive the confirmation and a calendar invitation.",
  );
  expect(dialog).not.toHaveTextContent("Shown for");
  await userEvent.click(
    within(dialog).getByRole("button", { name: "Continue" }),
  );
  expect(
    within(dialog).getByRole("heading", {
      name: "Finalize and email 1 person?",
    }),
  ).toBeInTheDocument();
  expect(
    within(dialog).getByRole("button", { name: "Finalize and send 1 email" }),
  ).toBeInTheDocument();
});
