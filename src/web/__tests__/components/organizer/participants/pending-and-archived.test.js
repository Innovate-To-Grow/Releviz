/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/organizer/support/workspace-mocks";

import "@testing-library/jest-dom";

import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createManagedParticipant } from "@/lib/api/participants";
import { resetServer } from "@/__tests__/components/organizer/support/server";
import {
  renderView,
  openAddPersonPanel,
} from "@/__tests__/components/organizer/support/workspace";

describe("scaled organizer workspace", () => {
  beforeEach(resetServer);

  test("reviews the invitation of an archived participant brought back", async () => {
    createManagedParticipant.mockResolvedValueOnce({
      participant: {
        id: "manual-1",
        name: "Returning Person",
        email: "returning@example.com",
      },
      created: false,
      restored: true,
      autoInvitedCount: 0,
      deliveryRequest: null,
    });
    renderView();
    const add = await openAddPersonPanel();
    await userEvent.type(add.name, "Returning Person");
    await userEvent.type(add.email, "returning@example.com");
    await userEvent.click(add.send);

    const review = await screen.findByRole("dialog", {
      name: "Send invitations",
    });
    await within(review).findByText("1 will get an invitation now");
    await userEvent.click(
      within(review).getByRole("button", { name: "Continue" }),
    );
    await userEvent.click(
      within(review).getByRole("button", { name: "Send 1 invitation" }),
    );
    expect(await within(add.dialog).findByRole("status")).toHaveTextContent(
      "Returning Person was added and their invitation is queued.",
    );
    expect(
      await screen.findByLabelText("Event delivery progress"),
    ).toHaveTextContent("1 queued");
  });

  test("disables the add buttons while the person is being added", async () => {
    let resolveCreate;
    createManagedParticipant.mockReturnValue(
      new Promise((resolve) => {
        resolveCreate = resolve;
      }),
    );
    renderView();
    const add = await openAddPersonPanel();
    await userEvent.type(add.name, "Manual Person");
    await userEvent.type(add.email, "manual@example.com");

    fireEvent.click(add.send);
    await waitFor(() =>
      expect(createManagedParticipant).toHaveBeenCalledTimes(1),
    );
    expect(add.send).toBeDisabled();
    expect(add.submit).toBeDisabled();
    fireEvent.click(add.send);
    expect(createManagedParticipant).toHaveBeenCalledTimes(1);

    resolveCreate({
      participant: {
        id: "manual-1",
        name: "Manual Person",
        email: "manual@example.com",
      },
      created: true,
      autoInvitedCount: 0,
    });
    await waitFor(() => expect(add.send).toBeEnabled());
  });
});
