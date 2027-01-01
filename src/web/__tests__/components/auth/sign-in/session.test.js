/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/auth/sign-in/sign-in-mocks";

import "@testing-library/jest-dom";

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useAuth } from "@/components/auth/AuthContext";
import ContinueWithEmailPage, {
  destinationAfterAuthentication,
} from "@/components/auth/ContinueWithEmailPage";
import { navigateTo } from "@/lib/shared/navigation";
import {
  resetSignInForm,
  sendCode,
  CODE_SENT_MESSAGE,
  login,
  requestEmailAuthCode,
  verifyEmailAuthCode,
  EVENT_NEXT,
} from "@/__tests__/components/auth/sign-in/sign-in-form";

describe("ContinueWithEmailPage", () => {
  beforeEach(resetSignInForm);

  describe("session state", () => {
    test("shows the account status banner until a code is requested", async () => {
      render(
        <ContinueWithEmailPage initialStatus="Your account has been deleted." />,
      );
      const banner = screen.getByRole("status");
      expect(banner).toHaveTextContent("Your account has been deleted.");
      expect(banner).toHaveClass("alert-success");

      await sendCode();
      expect(
        screen.queryByText("Your account has been deleted."),
      ).not.toBeInTheDocument();
      expect(screen.getByRole("status")).toHaveTextContent(CODE_SENT_MESSAGE);
    });

    test("redirects an authenticated account instead of rendering the login form", async () => {
      useAuth.mockReturnValue({
        user: { id: "member-1" },
        loading: false,
        nextStep: null,
        requiresProfileCompletion: false,
        login,
        requestEmailAuthCode,
        verifyEmailAuthCode,
      });

      render(<ContinueWithEmailPage next={EVENT_NEXT} />);

      expect(screen.queryByLabelText("Email")).not.toBeInTheDocument();
      expect(screen.getByRole("status")).toHaveTextContent(
        "Opening your account…",
      );
      await waitFor(() => expect(navigateTo).toHaveBeenCalledWith(EVENT_NEXT));
    });

    test("sends an authenticated incomplete profile to setup and avoids auth-entry loops", async () => {
      useAuth.mockReturnValue({
        user: { id: "member-1" },
        loading: false,
        nextStep: "complete_profile",
        requiresProfileCompletion: true,
        login,
        requestEmailAuthCode,
        verifyEmailAuthCode,
      });

      render(<ContinueWithEmailPage next="/login" />);

      await waitFor(() =>
        expect(navigateTo).toHaveBeenCalledWith(
          "/settings?complete_profile=1&next=%2Fdashboard",
        ),
      );
      expect(destinationAfterAuthentication("//evil.example", {})).toBe(
        "/dashboard",
      );
      expect(
        destinationAfterAuthentication(
          "/settings?complete_profile=1&next=%2Fevent%3Fcode%3DABC123",
          {},
        ),
      ).toBe("/event?code=ABC123");
      expect(
        destinationAfterAuthentication(
          "/settings?complete_profile=1&next=%2Fevent%3Fcode%3DABC123",
          { requires_profile_completion: true },
        ),
      ).toBe("/settings?complete_profile=1&next=%2Fevent%3Fcode%3DABC123");
      expect(
        destinationAfterAuthentication(
          "/settings?complete_profile=1&next=%2Flogin",
          {},
        ),
      ).toBe("/dashboard");
    });

    test("hides the form while the session is loading and keeps the typed email", async () => {
      useAuth.mockReturnValue({
        user: null,
        loading: true,
        login,
        requestEmailAuthCode,
        verifyEmailAuthCode,
      });
      const { rerender } = render(<ContinueWithEmailPage />);

      expect(screen.queryByLabelText("Email")).not.toBeInTheDocument();
      expect(screen.getByRole("status")).toHaveTextContent(
        "Checking your session…",
      );
      expect(navigateTo).not.toHaveBeenCalled();

      useAuth.mockReturnValue({
        user: null,
        loading: false,
        login,
        requestEmailAuthCode,
        verifyEmailAuthCode,
      });
      rerender(<ContinueWithEmailPage />);
      await userEvent.type(screen.getByLabelText("Email"), "ada@example.com");

      useAuth.mockReturnValue({
        user: null,
        loading: true,
        login,
        requestEmailAuthCode,
        verifyEmailAuthCode,
      });
      rerender(<ContinueWithEmailPage />);
      expect(screen.queryByLabelText("Email")).not.toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "Continue" }),
      ).not.toBeInTheDocument();
      expect(requestEmailAuthCode).not.toHaveBeenCalled();

      useAuth.mockReturnValue({
        user: null,
        loading: false,
        login,
        requestEmailAuthCode,
        verifyEmailAuthCode,
      });
      rerender(<ContinueWithEmailPage />);
      expect(screen.getByLabelText("Email")).toHaveValue("ada@example.com");
    });
  });
});
