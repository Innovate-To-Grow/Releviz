/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/organizer/support/workspace-mocks";

import "@testing-library/jest-dom";

import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { patchRosterParticipant } from "@/lib/api/roster";
import { resetServer } from "@/__tests__/components/organizer/support/server";
import { renderView } from "@/__tests__/components/organizer/support/workspace";
import { event } from "@/__tests__/components/organizer/support/event";

describe("scaled organizer workspace", () => {
  beforeEach(resetServer);

  test("saves a person's weight from their panel without touching anything else", async () => {
    patchRosterParticipant.mockResolvedValueOnce({
      participant: { id: "roster-1", weight: 0.35, included: true, version: 2 },
      resultsRevision: 4,
    });
    renderView();
    await userEvent.click(
      await screen.findByRole("button", { name: /^Ada Faculty/ }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Ada Faculty" });
    fireEvent.change(within(dialog).getByLabelText(/^Weight/), {
      target: { value: "0.35" },
    });
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));

    await waitFor(() =>
      expect(patchRosterParticipant).toHaveBeenCalledWith(
        event.code,
        "roster-1",
        { weight: 0.35, expectedVersion: 1 },
        "token",
      ),
    );
    expect(await screen.findByText("Saved.")).toBeInTheDocument();
  });

  test("saves a person's phone from their panel and shows it on the row", async () => {
    patchRosterParticipant.mockResolvedValueOnce({
      participant: {
        id: "roster-1",
        phone: "+1 (555) 010-0199",
        included: true,
        version: 2,
      },
      resultsRevision: 4,
    });
    renderView();
    expect(await screen.findByLabelText("Search participants")).toHaveAttribute(
      "placeholder",
      "Search name, email, phone or group",
    );
    await userEvent.click(screen.getByRole("button", { name: /^Ada Faculty/ }));
    const dialog = await screen.findByRole("dialog", { name: "Ada Faculty" });
    const phone = within(dialog).getByLabelText(/^Phone/);
    expect(phone).toHaveValue("");
    fireEvent.change(phone, { target: { value: "+1 (555) 010-0199" } });
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(patchRosterParticipant).toHaveBeenCalledWith(
        event.code,
        "roster-1",
        { phone: "+1 (555) 010-0199", expectedVersion: 1 },
        "token",
      ),
    );
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Cancel" }),
    );
    const row = screen
      .getByRole("rowheader", { name: /Ada Faculty/ })
      .closest("tr");
    expect(row).toHaveTextContent("ada@example.com · +1 (555) 010-0199");
  });

  test("refuses a bad phone locally and keeps a server refusal in the panel", async () => {
    patchRosterParticipant.mockRejectedValueOnce(
      Object.assign(new Error("Enter a valid phone number."), { status: 400 }),
    );
    renderView();
    await userEvent.click(
      await screen.findByRole("button", { name: /^Ada Faculty/ }),
    );
    const dialog = await screen.findByRole("dialog", { name: "Ada Faculty" });
    const phone = within(dialog).getByLabelText(/^Phone/);
    fireEvent.change(phone, { target: { value: "call me" } });
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(
      await within(dialog).findByText(
        "Enter a phone number with 7 to 32 digits.",
      ),
    ).toBeInTheDocument();
    expect(patchRosterParticipant).not.toHaveBeenCalled();

    fireEvent.change(phone, { target: { value: "+1 555 010 0199" } });
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Enter a valid phone number.",
    );
    // The typed value stays for a corrected retry.
    expect(phone).toHaveValue("+1 555 010 0199");
  });
});
