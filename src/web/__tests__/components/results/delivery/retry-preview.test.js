/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import { render, screen, waitFor, within } from "@testing-library/react";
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

test("the retry review shows the failed email and who is sent it again or canceled", async () => {
  const user = userEvent.setup();
  previewDeliveryRetry.mockResolvedValueOnce({
    preview: true,
    retryable: 3,
    obsolete: 1,
    email: previewEmail({
      to: "grace@example.com",
      subject: "You're invited to Scale event",
      attachments: [],
    }),
    sample: { name: "", email: "grace@example.com" },
  });
  render(
    <DeliveryRequestProgress
      initialRequest={{
        id: "delivery-3",
        operation: "invitation",
        delivery: { total: 4, permanentFailure: 4 },
      }}
      getToken={getToken}
    />,
  );
  await user.click(
    screen.getByRole("button", { name: "Retry failed recipients" }),
  );
  const dialog = emailDialog("Retry failed recipients");
  expect(
    await within(dialog).findByText("3 failed emails will be sent again"),
  ).toBeInTheDocument();
  expect(
    within(dialog).getByText("1 is no longer current and will be canceled"),
  ).toBeInTheDocument();
  expect(previewDeliveryRetry).toHaveBeenCalledWith("delivery-3", "token");
  expect(within(dialog).getByTitle("Email preview")).toHaveAttribute(
    "sandbox",
    "",
  );
  expect(dialog).toHaveTextContent("You're invited to Scale event");
  expect(dialog).toHaveTextContent(
    "Shown for grace@example.com. Each email goes out again as it was written.",
  );
  await user.click(within(dialog).getByRole("button", { name: "Continue" }));
  expect(
    within(dialog).getByRole("heading", { name: "Send 3 emails again now?" }),
  ).toHaveFocus();
  // Nothing was retried by looking.
  expect(retryDeliveryRequest).not.toHaveBeenCalled();
  await user.click(within(dialog).getByRole("button", { name: "Back" }));
  await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
  expect(
    screen.queryByRole("dialog", { name: "Retry failed recipients" }),
  ).not.toBeInTheDocument();
  expect(retryDeliveryRequest).not.toHaveBeenCalled();
});

test.each([
  [
    // Nothing can go out, so nothing is canceled either.
    { retryable: 0, obsolete: 2 },
    "These failed emails are no longer current for the event, so none can be sent again.",
    [],
  ],
  [
    { retryable: 1, obsolete: 1 },
    null,
    [
      "1 failed email will be sent again",
      "1 is no longer current and will be canceled",
    ],
  ],
  [
    { retryable: 0, obsolete: 0 },
    "There are no failed emails to send again.",
    [],
  ],
])("the retry review reads %o", async (counts, emptyMessage, lines) => {
  const user = userEvent.setup();
  previewDeliveryRetry.mockResolvedValueOnce({
    preview: true,
    ...counts,
    email: counts.retryable ? previewEmail() : null,
    sample: null,
  });
  render(
    <DeliveryRequestProgress
      initialRequest={{ id: "delivery-4", delivery: { permanentFailure: 2 } }}
      getToken={getToken}
    />,
  );
  await user.click(
    screen.getByRole("button", { name: "Retry failed recipients" }),
  );
  const dialog = emailDialog("Retry failed recipients");
  await waitFor(() =>
    expect(dialog).not.toHaveTextContent("Preparing the email preview…"),
  );
  expect(
    within(dialog)
      .queryAllByRole("listitem")
      .map((item) => item.textContent),
  ).toEqual(lines);
  const cont = within(dialog).getByRole("button", { name: "Continue" });
  if (emptyMessage) {
    expect(dialog).toHaveTextContent(emptyMessage);
    expect(cont).toBeDisabled();
  } else {
    expect(cont).toBeEnabled();
  }
});
