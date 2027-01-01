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
  deferred,
  OPENING_TEXT,
  STORED_TOKEN_KEY,
  failure,
  INACTIVE_TITLE,
  INACTIVE_BODY,
} from "@/__tests__/components/temporary-access/support/invitation";
import { openTempAccess, fetchTempAccessSession } from "@/lib/api/tempAccess";
import { render, act, waitFor } from "@testing-library/react";
import { StrictMode } from "react";
import TempAccessClient from "@/app/temp-access/TempAccessClient";
import { session } from "@/__tests__/components/temporary-access/support/temporary-event";
import { route } from "@/__tests__/components/temporary-access/support/session-mocks";
beforeEach(resetSession);
afterEach(restoreSession);

describe("temporary event access page", () => {
  test("opens the private invitation link once, even under Strict Mode, and strips it from the address", async () => {
    useInvitationLink("secret-link-token");
    const opening = deferred();
    openTempAccess.mockReturnValueOnce(opening.promise);

    render(
      <StrictMode>
        <TempAccessClient />
      </StrictMode>,
    );

    expect(screen.getByRole("status")).toHaveTextContent(OPENING_TEXT);
    expect(
      screen.queryByLabelText(/verification code/i),
    ).not.toBeInTheDocument();
    expect(window.location.search).toBe("?code=ABC123");
    expect(window.sessionStorage.getItem(STORED_TOKEN_KEY)).toBe(
      "secret-link-token",
    );

    await act(async () => opening.resolve(session()));

    expect(
      await screen.findByRole("heading", { name: "Design review" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("You are responding as Temporary Taylor"),
    ).toBeInTheDocument();
    expect(openTempAccess).toHaveBeenCalledTimes(1);
    expect(openTempAccess).toHaveBeenCalledWith({
      code: "ABC123",
      invitationToken: "secret-link-token",
    });
    expect(fetchTempAccessSession).not.toHaveBeenCalled();
    expect(window.sessionStorage.getItem(STORED_TOKEN_KEY)).toBeNull();
  });

  test("reopens an invitation kept in session storage after a reload", async () => {
    window.sessionStorage.setItem(STORED_TOKEN_KEY, "kept-token");

    render(<TempAccessClient />);

    expect(
      await screen.findByRole("heading", { name: "Design review" }),
    ).toBeInTheDocument();
    expect(openTempAccess).toHaveBeenCalledTimes(1);
    expect(openTempAccess).toHaveBeenCalledWith({
      code: "ABC123",
      invitationToken: "kept-token",
    });
    expect(fetchTempAccessSession).not.toHaveBeenCalled();
    expect(window.sessionStorage.getItem(STORED_TOKEN_KEY)).toBeNull();
  });

  test.each([
    ["404", failure("This invitation link is not active.", 404)],
    ["429", failure("throttled", 429)],
    ["network", failure("Failed to fetch")],
  ])(
    "keeps the invitation for a reload after a %s failure",
    async (_name, error) => {
      useInvitationLink();
      openTempAccess.mockRejectedValueOnce(error);
      const { unmount } = render(<TempAccessClient />);
      await waitFor(() =>
        expect(screen.queryByText(OPENING_TEXT)).not.toBeInTheDocument(),
      );
      expect(window.sessionStorage.getItem(STORED_TOKEN_KEY)).toBe("tok");
      unmount();

      route.searchParams = new URLSearchParams("code=ABC123");
      window.history.replaceState({}, "", "/temp-access?code=ABC123");
      render(<TempAccessClient />);
      expect(
        await screen.findByRole("heading", { name: "Design review" }),
      ).toBeInTheDocument();
      expect(openTempAccess).toHaveBeenLastCalledWith({
        code: "ABC123",
        invitationToken: "tok",
      });
      expect(fetchTempAccessSession).not.toHaveBeenCalled();
      expect(window.sessionStorage.getItem(STORED_TOKEN_KEY)).toBeNull();
    },
  );

  test("explains an inactive invitation link without offering a retry", async () => {
    useInvitationLink();
    openTempAccess.mockRejectedValueOnce(
      Object.assign(new Error("This invitation link is not active."), {
        status: 404,
        errorCode: "temp_invitation_inactive",
      }),
    );

    render(<TempAccessClient />);

    expect(
      await screen.findByRole("heading", { name: INACTIVE_TITLE }),
    ).toBeInTheDocument();
    expect(screen.getByText(INACTIVE_BODY)).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Try again" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(openTempAccess).toHaveBeenCalledTimes(1);
    expect(fetchTempAccessSession).not.toHaveBeenCalled();
  });
});
