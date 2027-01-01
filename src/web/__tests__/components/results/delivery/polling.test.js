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
  setTabVisibility,
  tick,
} from "@/__tests__/components/results/support/timers";

beforeEach(resetPanel);

test(
  "delivery progress skips a hidden tab and catches up the moment it is shown",
  withFakeTimers(async () => {
    fetchDeliveryRequest.mockResolvedValue({
      id: "delivery-3",
      operation: "invitation",
      delivery: { total: 2, pending: 1, sent: 1 },
    });
    setTabVisibility("hidden");
    render(
      <DeliveryRequestProgress
        initialRequest={{
          id: "delivery-3",
          delivery: { total: 2, pending: 2 },
        }}
        getToken={getToken}
      />,
    );
    await tick(30000);
    expect(fetchDeliveryRequest).not.toHaveBeenCalled();
    setTabVisibility("visible");
    await act(async () => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    await waitFor(() => expect(fetchDeliveryRequest).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(screen.getByLabelText("Delivery progress")).toHaveTextContent(
        "1 sent",
      ),
    );
  }),
);

test(
  "delivery progress waits for pushed changes and re-reads at once when one arrives",
  withFakeTimers(async () => {
    fetchDeliveryRequest.mockResolvedValue({
      id: "delivery-5",
      operation: "invitation",
      delivery: { total: 3, pending: 2, sent: 1 },
    });
    const card = (liveVersion) => (
      <DeliveryRequestProgress
        initialRequest={{
          id: "delivery-5",
          delivery: { total: 3, pending: 3 },
        }}
        getToken={getToken}
        pushed
        liveVersion={liveVersion}
      />
    );
    const { rerender, unmount } = render(card(0));
    // With the server pushing changes there is no read at the live pace,
    // only the backstop a minute on.
    await tick(3000);
    expect(fetchDeliveryRequest).not.toHaveBeenCalled();
    await tick(57000);
    await waitFor(() => expect(fetchDeliveryRequest).toHaveBeenCalledTimes(1));
    // A pushed change is read at once.
    rerender(card(1));
    await waitFor(() => expect(fetchDeliveryRequest).toHaveBeenCalledTimes(2));
    await waitFor(() =>
      expect(screen.getByLabelText("Delivery progress")).toHaveTextContent(
        "1 sent",
      ),
    );
    // Once the run has settled a change is nothing to read for.
    fetchDeliveryRequest.mockResolvedValue({
      id: "delivery-5",
      operation: "invitation",
      delivery: { total: 3, sent: 3 },
    });
    rerender(card(2));
    await waitFor(() => expect(fetchDeliveryRequest).toHaveBeenCalledTimes(3));
    await waitFor(() =>
      expect(screen.getByLabelText("Delivery progress")).toHaveTextContent(
        "Complete",
      ),
    );
    rerender(card(3));
    await tick(60000);
    expect(fetchDeliveryRequest).toHaveBeenCalledTimes(3);

    // A card mounted mid-session starts from the count it is given rather
    // than reading at once for changes it never saw.
    unmount();
    fetchDeliveryRequest.mockClear();
    render(card(3));
    await tick(3000);
    expect(fetchDeliveryRequest).not.toHaveBeenCalled();
    await tick(57000);
    await waitFor(() => expect(fetchDeliveryRequest).toHaveBeenCalledTimes(1));
  }),
);
