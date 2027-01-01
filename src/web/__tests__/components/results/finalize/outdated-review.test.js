/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/results/support/api-mocks";

import "@testing-library/jest-dom";

import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { previewFinalMeeting } from "@/lib/api/events";
import {
  resetPanel,
  recommendation,
} from "@/__tests__/components/results/support/panel";

import { renderFinalize } from "@/__tests__/components/results/fixtures/selection";

beforeEach(resetPanel);

test("finalize refuses a review reply that does not say who would be emailed", async () => {
  // A reply without `recipientCount` (an older server) says nothing about
  // the confirmation email, so it must not read as "nobody is emailed".
  previewFinalMeeting.mockResolvedValue({
    attendance: { availableParticipantTotal: 4 },
  });
  renderFinalize(recommendation);
  // The attendance needs no count of recipients.
  expect(await screen.findByText("4")).toBeInTheDocument();
  await userEvent.click(
    screen.getByRole("button", { name: "Finalize meeting" }),
  );
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Unable to check who would get the confirmation email.",
  );
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});
