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
  failure,
  STORED_TOKEN_KEY,
  THROTTLED_TEXT,
} from "@/__tests__/components/temporary-access/support/invitation";
import { openTempAccess, fetchTempAccessSession } from "@/lib/api/tempAccess";
import { render, act } from "@testing-library/react";
import TempAccessClient from "@/app/temp-access/TempAccessClient";
import { route } from "@/__tests__/components/temporary-access/support/session-mocks";
import {
  session,
  participant,
} from "@/__tests__/components/temporary-access/support/temporary-event";
import userEvent from "@testing-library/user-event";
beforeEach(resetSession);
afterEach(restoreSession);

describe("temporary event access page", () => {
  test.each(["success", "failure"])(
    "ignores a late %s from a previous invitation after the link changes",
    async (outcome) => {
      useInvitationLink("first");
      const first = deferred();
      openTempAccess.mockReturnValueOnce(first.promise);
      const view = render(<TempAccessClient />);
      expect(openTempAccess).toHaveBeenCalledTimes(1);

      route.searchParams = new URLSearchParams("code=ABC123&invitation=second");
      openTempAccess.mockResolvedValueOnce(
        session({ participant: participant({ name: "Second Sam" }) }),
      );
      await act(async () => view.rerender(<TempAccessClient />));
      expect(
        await screen.findByText("You are responding as Second Sam"),
      ).toBeInTheDocument();
      expect(openTempAccess).toHaveBeenLastCalledWith({
        code: "ABC123",
        invitationToken: "second",
      });

      await act(async () =>
        outcome === "success"
          ? first.resolve(
              session({ participant: participant({ name: "First Fran" }) }),
            )
          : first.reject(failure("old failure", 429)),
      );

      expect(
        screen.getByText("You are responding as Second Sam"),
      ).toBeInTheDocument();
      expect(screen.queryByText(/First Fran/)).not.toBeInTheDocument();
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(window.sessionStorage.getItem(STORED_TOKEN_KEY)).toBeNull();
    },
  );

  test("keeps the invitation in memory when session storage is unavailable", async () => {
    const blocked = () => {
      throw new Error("storage blocked");
    };
    const spies = ["getItem", "setItem", "removeItem"].map((method) =>
      jest.spyOn(window.Storage.prototype, method).mockImplementation(blocked),
    );
    try {
      useInvitationLink();
      openTempAccess.mockRejectedValueOnce(failure("throttled", 429));
      render(<TempAccessClient />);
      expect(await screen.findByRole("alert")).toHaveTextContent(
        THROTTLED_TEXT,
      );

      // The address no longer carries the token once it has been stripped.
      route.searchParams = new URLSearchParams("code=ABC123");
      await userEvent.click(screen.getByRole("button", { name: "Try again" }));

      expect(
        await screen.findByRole("heading", { name: "Design review" }),
      ).toBeInTheDocument();
      expect(openTempAccess).toHaveBeenCalledTimes(2);
      expect(openTempAccess).toHaveBeenLastCalledWith({
        code: "ABC123",
        invitationToken: "tok",
      });
      expect(fetchTempAccessSession).not.toHaveBeenCalled();
    } finally {
      spies.forEach((spy) => spy.mockRestore());
    }
  });
});
