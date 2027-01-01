/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { DeliveryRequestProgress } from "@/components/schedule/OrganizerScalePanels";
import {
  fetchDeliveryRequest,
  previewDeliveryRetry,
  retryDeliveryRequest,
} from "@/lib/api/events";
import {
  resetPanel,
  getToken,
} from "@/__tests__/components/results/support/panel";
import {
  withFakeTimers,
  tick,
} from "@/__tests__/components/results/support/timers";
import {
  previewEmail,
  readyToContinue,
} from "@/__tests__/components/results/support/email";

beforeEach(resetPanel);

test(
  "delivery progress polls a waiting run on the live pace, eases off while it stalls, and stops once it settles",
  withFakeTimers(async (user) => {
    const onChange = jest.fn();
    retryDeliveryRequest.mockResolvedValue({
      id: "delivery-1",
      operation: "reminder",
      summary: { recipientTotal: 5, pending: 2, sent: 3 },
    });
    fetchDeliveryRequest
      .mockResolvedValueOnce({
        request: {
          id: "delivery-1",
          operation: "reminder",
          delivery: { total: 5, pending: 2, sent: 3 },
        },
      })
      .mockResolvedValueOnce({
        deliveryRequest: {
          id: "delivery-1",
          operation: "reminder",
          delivery: { total: 5, sent: 5, canceled: 1 },
        },
      });
    render(
      <DeliveryRequestProgress
        initialRequest={{
          id: "delivery-1",
          summary: { recipientTotal: 5, permanentFailure: 2, canceled: 1 },
        }}
        getToken={getToken}
        onChange={onChange}
      />,
    );
    const card = screen.getByLabelText("Delivery progress");
    expect(card).toHaveTextContent("Needs attention");
    expect(card).toHaveTextContent("1 canceled");
    // A settled run is never re-read, and the card has no refresh button:
    // it keeps itself current on its own while recipients are waiting.
    expect(
      screen.queryByRole("button", { name: /refresh/i }),
    ).not.toBeInTheDocument();
    await tick(15000);
    expect(fetchDeliveryRequest).not.toHaveBeenCalled();

    previewDeliveryRetry.mockResolvedValue({
      preview: true,
      retryable: 2,
      obsolete: 0,
      email: previewEmail({ subject: "Reminder: Scale event" }),
      sample: { name: "Ada Lovelace", email: "ada@example.com" },
    });
    await user.click(
      screen.getByRole("button", { name: "Retry failed recipients" }),
    );
    const dialog = await screen.findByRole("dialog", {
      name: "Retry failed recipients",
    });
    await user.click(await readyToContinue(dialog));
    await user.click(
      within(dialog).getByRole("button", { name: "Send 2 again" }),
    );
    await waitFor(() =>
      expect(retryDeliveryRequest).toHaveBeenCalledWith("delivery-1", "token"),
    );
    await waitFor(() => expect(card).toHaveTextContent("2 queued"));
    expect(
      screen.queryByRole("dialog", { name: "Retry failed recipients" }),
    ).not.toBeInTheDocument();
    expect(onChange).toHaveBeenCalledTimes(1);

    // Recipients are waiting again: the first read comes 3 s on and finds
    // the same counts, so the next one waits 4.5 s ...
    await tick(3000);
    await waitFor(() =>
      expect(fetchDeliveryRequest).toHaveBeenCalledWith("delivery-1", "token"),
    );
    expect(onChange).toHaveBeenCalledTimes(2);
    await tick(4499);
    expect(fetchDeliveryRequest).toHaveBeenCalledTimes(1);
    await tick(1);
    await waitFor(() => expect(fetchDeliveryRequest).toHaveBeenCalledTimes(2));
    // ... and that one finds everyone sent, so the reads stop.
    await waitFor(() => expect(card).toHaveTextContent("Complete"));
    expect(card).toHaveTextContent("5 sent");
    expect(card).toHaveTextContent("0 queued");
    expect(card).toHaveTextContent("1 canceled");
    expect(onChange).toHaveBeenCalledTimes(3);
    await tick(60000);
    expect(fetchDeliveryRequest).toHaveBeenCalledTimes(2);
  }),
);

test("delivery progress offers Show failed while anyone failed and Dismiss once nothing is waiting", () => {
  const onShowFailed = jest.fn();
  const onDismiss = jest.fn();
  const card = (delivery, handlers = { onShowFailed, onDismiss }) => (
    <DeliveryRequestProgress
      initialRequest={{ id: "delivery-7", delivery }}
      getToken={getToken}
      {...handlers}
    />
  );
  const finished = render(card({ total: 3, sent: 2, permanentFailure: 1 }));
  fireEvent.click(screen.getByRole("button", { name: "Show failed" }));
  expect(onShowFailed).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
  expect(onDismiss).toHaveBeenCalledTimes(1);
  finished.unmount();

  // Still sending: nothing to dismiss yet, and nobody failed.
  const sending = render(card({ total: 3, sent: 1, pending: 2 }));
  expect(
    screen.queryByRole("button", { name: "Show failed" }),
  ).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Dismiss" }),
  ).not.toBeInTheDocument();
  sending.unmount();

  // Without the callbacks a finished run shows no links at all.
  render(card({ total: 3, sent: 3 }, {}));
  expect(document.querySelector(".delivery-progress__actions")).toBeNull();
});
