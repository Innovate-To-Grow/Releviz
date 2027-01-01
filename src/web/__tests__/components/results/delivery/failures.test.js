/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import { render, screen, within } from "@testing-library/react";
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
import { readyToContinue } from "@/__tests__/components/results/support/email";

beforeEach(resetPanel);

test(
  "delivery progress exposes refresh and retry errors",
  withFakeTimers(async (user) => {
    fetchDeliveryRequest.mockRejectedValueOnce(
      new Error("progress unavailable"),
    );
    previewDeliveryRetry
      .mockRejectedValueOnce(new Error(""))
      .mockResolvedValue({ preview: true, retryable: 1, obsolete: 0 });
    retryDeliveryRequest
      .mockRejectedValueOnce(new Error("retry unavailable"))
      .mockRejectedValueOnce(new Error(""));
    render(
      <DeliveryRequestProgress
        initialRequest={{
          id: "delivery-2",
          delivery: { pending: 1, permanentFailure: 1 },
        }}
        getToken={getToken}
      />,
    );
    await tick(3000);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "progress unavailable",
    );

    // A failed preview keeps the review from going on.
    await user.click(
      screen.getByRole("button", { name: "Retry failed recipients" }),
    );
    let dialog = await screen.findByRole("dialog", {
      name: "Retry failed recipients",
    });
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Unable to check which emails can be sent again.",
    );
    expect(
      within(dialog).getByRole("button", { name: "Continue" }),
    ).toBeDisabled();
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));

    // A failed retry stays on the confirmation with its error.
    await user.click(
      screen.getByRole("button", { name: "Retry failed recipients" }),
    );
    dialog = await screen.findByRole("dialog", {
      name: "Retry failed recipients",
    });
    await user.click(await readyToContinue(dialog));
    await user.click(
      within(dialog).getByRole("button", { name: "Send 1 again" }),
    );
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "retry unavailable",
    );
    expect(
      within(dialog).getByRole("heading", { name: "Send 1 email again now?" }),
    ).toBeInTheDocument();
    await user.click(
      within(dialog).getByRole("button", { name: "Send 1 again" }),
    );
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Unable to retry failed recipients.",
    );
    expect(retryDeliveryRequest).toHaveBeenCalledTimes(2);
  }),
);
