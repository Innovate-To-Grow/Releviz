/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { DeliveryRequestProgress } from "@/components/schedule/OrganizerScalePanels";
import { previewDeliveryRetry, retryDeliveryRequest } from "@/lib/api/events";
import {
  resetPanel,
  getToken,
} from "@/__tests__/components/results/support/panel";
import {
  previewEmail,
  emailDialog,
} from "@/__tests__/components/results/support/email";

beforeEach(resetPanel);

test.each([
  // What an older server answers: it ignores `preview` and retries.
  [
    "a retry's reply",
    {
      deliveryRequest: { id: "delivery-6", delivery: { pending: 2 } },
      retried: 2,
    },
  ],
  ["a reply without the preview flag", { retryable: 2, obsolete: 0 }],
  ["a preview without its counts", { preview: true, email: null }],
  [
    "a preview with a count missing",
    { preview: true, retryable: 2, email: previewEmail() },
  ],
])("the retry review refuses %s", async (_label, reply) => {
  const user = userEvent.setup();
  previewDeliveryRetry.mockResolvedValueOnce(reply);
  render(
    <DeliveryRequestProgress
      initialRequest={{ id: "delivery-6", delivery: { permanentFailure: 2 } }}
      getToken={getToken}
    />,
  );
  await user.click(
    screen.getByRole("button", { name: "Retry failed recipients" }),
  );
  const dialog = emailDialog("Retry failed recipients");
  // Not "nothing to send": the reply said nothing about what a retry sends.
  expect(await within(dialog).findByRole("alert")).toHaveTextContent(
    "Unable to check which emails can be sent again.",
  );
  expect(dialog).not.toHaveTextContent(
    "There are no failed emails to send again.",
  );
  expect(within(dialog).queryByTitle("Email preview")).not.toBeInTheDocument();
  expect(
    within(dialog).getByRole("button", { name: "Continue" }),
  ).toBeDisabled();
  expect(retryDeliveryRequest).not.toHaveBeenCalled();
});

test("a retry preview that answers after the review closed is dropped", async () => {
  const user = userEvent.setup();
  let answer;
  previewDeliveryRetry.mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        answer = resolve;
      }),
  );
  let failure;
  previewDeliveryRetry.mockImplementationOnce(
    () =>
      new Promise((_resolve, reject) => {
        failure = reject;
      }),
  );
  render(
    <DeliveryRequestProgress
      initialRequest={{ id: "delivery-5", delivery: { permanentFailure: 1 } }}
      getToken={getToken}
    />,
  );
  const retry = screen.getByRole("button", { name: "Retry failed recipients" });
  await user.click(retry);
  await user.click(
    within(emailDialog("Retry failed recipients")).getByRole("button", {
      name: "Cancel",
    }),
  );
  await act(async () => answer({ preview: true, retryable: 1, obsolete: 0 }));
  expect(
    screen.queryByRole("dialog", { name: "Retry failed recipients" }),
  ).not.toBeInTheDocument();

  await user.click(retry);
  await user.click(
    within(emailDialog("Retry failed recipients")).getByRole("button", {
      name: "Cancel",
    }),
  );
  await act(async () => failure(new Error("late")));
  expect(
    screen.queryByRole("dialog", { name: "Retry failed recipients" }),
  ).not.toBeInTheDocument();
  expect(screen.queryByText("late")).not.toBeInTheDocument();
});
