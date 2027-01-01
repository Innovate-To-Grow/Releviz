/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/temporary-access/support/session-mocks";

import "@testing-library/jest-dom";

import { screen } from "@testing-library/react";
import {
  resetSession,
  restoreSession,
} from "@/__tests__/components/temporary-access/support/session";
import {
  useInvitationLink,
  THROTTLED_TEXT,
  STORED_TOKEN_KEY,
  deferred,
  failure,
  OPEN_FAILED_TEXT,
  OPENING_TEXT,
} from "@/__tests__/components/temporary-access/support/invitation";
import { openTempAccess } from "@/lib/api/tempAccess";
import { render, waitFor, act } from "@testing-library/react";
import TempAccessClient from "@/app/temp-access/TempAccessClient";
import userEvent from "@testing-library/user-event";
import { session } from "@/__tests__/components/temporary-access/support/temporary-event";
beforeEach(resetSession);
afterEach(restoreSession);

describe("temporary event access page", () => {
  test("offers a retry when the invitation is throttled and never loses the token", async () => {
    useInvitationLink();
    openTempAccess.mockRejectedValueOnce(
      Object.assign(new Error("throttled"), {
        status: 429,
        retryAfterSeconds: 30,
      }),
    );

    render(<TempAccessClient />);

    expect(await screen.findByRole("alert")).toHaveTextContent(THROTTLED_TEXT);
    const retry = screen.getByRole("button", { name: "Try again" });
    expect(retry).toHaveFocus();
    expect(window.sessionStorage.getItem(STORED_TOKEN_KEY)).toBe("tok");

    await userEvent.click(retry);

    expect(
      await screen.findByRole("heading", { name: "Design review" }),
    ).toBeInTheDocument();
    expect(openTempAccess).toHaveBeenCalledTimes(2);
    expect(openTempAccess).toHaveBeenLastCalledWith({
      code: "ABC123",
      invitationToken: "tok",
    });
    expect(window.sessionStorage.getItem(STORED_TOKEN_KEY)).toBeNull();
  });

  test("offers a retry after a network or server failure until the invitation opens", async () => {
    useInvitationLink();
    const retrying = deferred();
    openTempAccess
      .mockRejectedValueOnce(failure("Failed to fetch"))
      .mockRejectedValueOnce(failure("Server error", 500))
      .mockReturnValueOnce(retrying.promise);

    render(<TempAccessClient />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      OPEN_FAILED_TEXT,
    );

    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(openTempAccess).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      OPEN_FAILED_TEXT,
    );
    expect(window.sessionStorage.getItem(STORED_TOKEN_KEY)).toBe("tok");

    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(screen.getByRole("status")).toHaveTextContent(OPENING_TEXT);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await act(async () => retrying.resolve(session()));
    expect(
      await screen.findByRole("heading", { name: "Design review" }),
    ).toBeInTheDocument();
    expect(openTempAccess).toHaveBeenCalledTimes(3);
  });

  test("treats an incomplete open response as a retryable failure", async () => {
    useInvitationLink();
    openTempAccess.mockResolvedValueOnce({});

    render(<TempAccessClient />);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      OPEN_FAILED_TEXT,
    );
    expect(window.sessionStorage.getItem(STORED_TOKEN_KEY)).toBe("tok");
    expect(
      screen.queryByRole("heading", { name: "Design review" }),
    ).not.toBeInTheDocument();
  });
});
