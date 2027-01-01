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
} from "@/__tests__/components/results/support/panel";
import { previewEventLifecycle, updateEventLifecycle } from "@/lib/api/events";
import { previewEmail } from "@/__tests__/components/results/support/email";
import { render } from "@testing-library/react";
import { EventControls } from "@/components/schedule/OrganizerScalePanels";
import userEvent from "@testing-library/user-event";
beforeEach(resetPanel);

test("reactivating an archived event that holds a confirmed meeting reviews the cancellations first", async () => {
  previewEventLifecycle.mockResolvedValueOnce({
    cancellation: {
      recipientCount: 2,
      email: previewEmail({ subject: "Scale event was canceled" }),
      sample: { name: "Ada Lovelace", email: "ada@example.com" },
    },
  });
  render(
    <EventControls
      event={{
        ...baseEvent,
        status: "archived",
        finalMeeting: { id: "final-1", active: true },
      }}
      setEvent={jest.fn()}
      getToken={getToken}
      setDeliveryRequest={jest.fn()}
    />,
  );

  await userEvent.click(
    screen.getByRole("button", { name: "Reactivate event" }),
  );
  const dialog = await screen.findByRole("dialog", {
    name: "Reopen scheduling",
  });
  expect(dialog).toHaveTextContent(
    "2 people who received the confirmation will be told the meeting is canceled.",
  );
  expect(updateEventLifecycle).not.toHaveBeenCalled();
});
