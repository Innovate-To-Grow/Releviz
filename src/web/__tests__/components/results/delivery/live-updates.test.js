/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import { act, render, screen, waitFor } from "@testing-library/react";
import { DeliveryRequestProgress } from "@/components/schedule/OrganizerScalePanels";
import { fetchDeliveryRequest } from "@/lib/api/events";
import {
  resetPanel,
  getToken,
} from "@/__tests__/components/results/support/panel";
import {
  withFakeTimers,
  tick,
} from "@/__tests__/components/results/support/timers";

beforeEach(resetPanel);

test(
  "delivery progress reads at once whenever the stream opens",
  withFakeTimers(async () => {
    fetchDeliveryRequest.mockResolvedValue({
      id: "delivery-6",
      operation: "invitation",
      delivery: { total: 3, pending: 2, sent: 1 },
    });
    const card = (pushed, liveVersion) => (
      <DeliveryRequestProgress
        initialRequest={{
          id: "delivery-6",
          delivery: { total: 3, pending: 3 },
        }}
        getToken={getToken}
        pushed={pushed}
        liveVersion={liveVersion}
      />
    );
    const { rerender } = render(card(false, 0));
    // The stream opens before the card's first poll: `pushed` and the count
    // change in the same render, and the card reads at once rather than at
    // the backstop a minute on.
    await tick(1000);
    expect(fetchDeliveryRequest).not.toHaveBeenCalled();
    rerender(card(true, 1));
    await waitFor(() => expect(fetchDeliveryRequest).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(screen.getByLabelText("Delivery progress")).toHaveTextContent(
        "1 sent",
      ),
    );
    // From there on it waits for changes, with only the backstop behind.
    await tick(3000);
    expect(fetchDeliveryRequest).toHaveBeenCalledTimes(1);
    // The stream drops, so the card polls at the live pace again ...
    rerender(card(false, 1));
    await tick(3000);
    await waitFor(() => expect(fetchDeliveryRequest).toHaveBeenCalledTimes(2));
    // ... and when it reopens the card catches up at once once more.
    rerender(card(true, 2));
    await waitFor(() => expect(fetchDeliveryRequest).toHaveBeenCalledTimes(3));
    await tick(3000);
    expect(fetchDeliveryRequest).toHaveBeenCalledTimes(3);
  }),
);

test(
  "delivery progress keeps its pace while the organizer works in the page",
  withFakeTimers(async () => {
    // Email is not sent any faster for a click, so activity does not pull
    // the next read in the way it does for the workspace's live sync.
    fetchDeliveryRequest.mockResolvedValue({
      id: "delivery-4",
      delivery: { total: 3, pending: 3 },
    });
    render(
      <DeliveryRequestProgress
        initialRequest={{
          id: "delivery-4",
          delivery: { total: 3, pending: 3 },
        }}
        getToken={getToken}
      />,
    );
    await tick(3000);
    await waitFor(() => expect(fetchDeliveryRequest).toHaveBeenCalledTimes(1));
    // Nothing moved: the next read is 4.5 s out, and stays there.
    await tick(1000);
    await act(async () => {
      document.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    });
    await tick(3499);
    expect(fetchDeliveryRequest).toHaveBeenCalledTimes(1);
    await tick(1);
    await waitFor(() => expect(fetchDeliveryRequest).toHaveBeenCalledTimes(2));
  }),
);
