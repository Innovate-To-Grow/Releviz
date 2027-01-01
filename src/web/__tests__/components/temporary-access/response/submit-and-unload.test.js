/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/temporary-access/support/session-mocks";

import "@testing-library/jest-dom";

import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import TempAccessClient from "@/app/temp-access/TempAccessClient";
import { updateTempAccessParticipant } from "@/lib/api/tempAccess";
import {
  resetSession,
  restoreSession,
} from "@/__tests__/components/temporary-access/support/session";
import { participant } from "@/__tests__/components/temporary-access/support/temporary-event";

describe("temporary event access page", () => {
  beforeEach(resetSession);

  afterEach(restoreSession);

  test("reports a submit conflict and a generic submit failure", async () => {
    render(<TempAccessClient />);
    const submit = await screen.findByRole("button", {
      name: "Submit availability",
    });
    updateTempAccessParticipant.mockRejectedValueOnce(
      Object.assign(new Error("conflict"), {
        status: 409,
        participant: participant({ version: 9, availabilityInperson: [1, 1] }),
      }),
    );
    await userEvent.click(submit);
    expect(
      await screen.findByText(
        "This schedule changed somewhere else. Reload the latest response before submitting.",
      ),
    ).toBeInTheDocument();
    expect(submit).toBeDisabled();
    await userEvent.click(
      screen.getByRole("button", { name: "Reload latest response" }),
    );
    await waitFor(() => expect(submit).toBeEnabled());

    updateTempAccessParticipant.mockRejectedValueOnce(new Error(""));
    await userEvent.click(submit);
    expect(
      await screen.findByText("Failed to submit availability."),
    ).toBeInTheDocument();
  });

  test("warns before unloading with unsaved work", async () => {
    render(<TempAccessClient />);
    await screen.findByRole("button", { name: "Paint in-person" });
    const dispatch = () => {
      const unload = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(unload);
      return unload.defaultPrevented;
    };
    expect(dispatch()).toBe(false);
    let release;
    updateTempAccessParticipant.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          release = resolve;
        }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Paint in-person" }),
    );
    await screen.findByText("Saving draft…");
    expect(dispatch()).toBe(true);
    await waitFor(() => expect(release).toBeDefined());
    await act(async () => {
      release({
        participant: participant({ availabilityInperson: [1, 0], version: 2 }),
      });
    });
    await screen.findByText("Draft saved. Submit when you are ready.");
    expect(dispatch()).toBe(false);
  });
});
