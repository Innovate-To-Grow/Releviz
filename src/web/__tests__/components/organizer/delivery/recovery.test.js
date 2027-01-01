/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/organizer/support/workspace-mocks";

import "@testing-library/jest-dom";

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { fetchRoster } from "@/lib/api/roster";
import { resetServer } from "@/__tests__/components/organizer/support/server";
import {
  rosterListing,
  event,
} from "@/__tests__/components/organizer/support/event";
import { renderView } from "@/__tests__/components/organizer/support/workspace";

describe("scaled organizer workspace", () => {
  beforeEach(resetServer);

  test("recovers the latest durable delivery request from the roster response", async () => {
    fetchRoster.mockResolvedValueOnce(
      rosterListing({
        participants: [],
        pagination: { page: 1, pageSize: 50, total: 0, pages: 0 },
        stats: { total: 0, submitted: 0, notSubmitted: 0, groups: [] },
        overall: { total: 0, submitted: 0, notSubmitted: 0 },
        latestDeliveryRequest: {
          id: "recovered-delivery",
          operation: "invitation",
          delivery: { total: 3, pending: 2, sent: 1 },
        },
      }),
    );
    renderView();
    expect(
      await screen.findByLabelText("Event delivery progress"),
    ).toHaveTextContent("2 queued");
  });

  test("restores durable delivery progress after a browser refresh and lets it be dismissed", async () => {
    window.sessionStorage.setItem(
      `releviz.delivery-request.${event.code}`,
      JSON.stringify({
        id: "stored-delivery",
        operation: "final_confirmation",
        delivery: { total: 5, sent: 5 },
      }),
    );
    renderView();
    const card = await screen.findByLabelText("Event delivery progress");
    expect(card).toHaveTextContent("Complete");
    await userEvent.click(
      within(card).getByRole("button", { name: "Dismiss" }),
    );
    expect(
      screen.queryByLabelText("Event delivery progress"),
    ).not.toBeInTheDocument();
    expect(
      window.sessionStorage.getItem(`releviz.delivery-request.${event.code}`),
    ).toBeNull();
  });
});
