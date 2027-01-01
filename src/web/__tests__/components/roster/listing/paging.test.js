/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/roster/support/roster-mocks";

import "@testing-library/jest-dom";

import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { createRef } from "react";
import { fetchRoster } from "@/lib/api/roster";
import {
  resetPanel,
  renderPanel,
} from "@/__tests__/components/roster/support/panel";
import {
  participant,
  rosterResponse,
} from "@/__tests__/components/roster/support/people";

beforeEach(resetPanel);

describe("RosterPanel search, filters and paging", () => {
  test("pages through a large roster, changes the page size, and clamps a page past the end", async () => {
    const many = Array.from({ length: 26 }, (_entry, index) =>
      participant({ id: `p-${index}`, name: `Person ${index}` }),
    );
    fetchRoster.mockImplementation((_code, { page }) =>
      Promise.resolve({
        ...rosterResponse(many),
        pagination: { page, pageSize: 25, total: 60, pages: 3 },
      }),
    );
    const panel = createRef();
    await renderPanel({ ref: panel });
    await screen.findByText("Page 1 of 3");
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() =>
      expect(fetchRoster).toHaveBeenLastCalledWith(
        "ROSTER1",
        expect.objectContaining({ page: 2 }),
        "token",
      ),
    );
    await screen.findByText("Page 2 of 3");
    fireEvent.click(screen.getByRole("button", { name: "Previous" }));
    await screen.findByText("Page 1 of 3");
    fireEvent.change(screen.getByLabelText("Rows per page"), {
      target: { value: "100" },
    });
    await waitFor(() =>
      expect(fetchRoster).toHaveBeenLastCalledWith(
        "ROSTER1",
        expect.objectContaining({ page: 1, pageSize: 100 }),
        "token",
      ),
    );

    // People removed elsewhere: page 3 no longer exists, so the last page
    // is shown instead.
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    fireEvent.click(await screen.findByRole("button", { name: "Next" }));
    await screen.findByText("Page 3 of 3");
    fetchRoster.mockImplementation((_code, { page }) =>
      Promise.resolve({
        ...rosterResponse(many),
        pagination: { page, pageSize: 100, total: 40, pages: 1 },
      }),
    );
    // A silent refresh through the ref, as the live sync does, notices it
    // and lands on the last page on its own.
    await act(async () => {
      await panel.current.refresh("token", { silent: true });
    });
    await waitFor(() =>
      expect(fetchRoster).toHaveBeenLastCalledWith(
        "ROSTER1",
        expect.objectContaining({ page: 1, pageSize: 100 }),
        "token",
      ),
    );
    await screen.findByText("Page 1 of 1");
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
  });
});
