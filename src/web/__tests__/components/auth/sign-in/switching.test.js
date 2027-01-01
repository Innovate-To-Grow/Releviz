/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/auth/sign-in/sign-in-mocks";

import "@testing-library/jest-dom";

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ContinueWithEmailPage from "@/components/auth/ContinueWithEmailPage";
import {
  resetSignInForm,
  requestEmailAuthCode,
  switchToPassword,
} from "@/__tests__/components/auth/sign-in/sign-in-form";

describe("ContinueWithEmailPage", () => {
  beforeEach(resetSignInForm);

  describe("mode switching", () => {
    test("carries the email across both modes and clears feedback", async () => {
      requestEmailAuthCode.mockRejectedValueOnce(
        new Error("Email unavailable"),
      );
      render(<ContinueWithEmailPage />);

      await userEvent.type(screen.getByLabelText("Email"), "ada@example.com");
      await userEvent.click(screen.getByRole("button", { name: "Continue" }));
      await screen.findByRole("alert");

      await switchToPassword();
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(
        screen.getByRole("heading", { name: "Welcome to Releviz" }),
      ).toBeInTheDocument();
      expect(screen.getByRole("img", { name: "Releviz" })).toBeInTheDocument();
      expect(screen.getByLabelText("Email")).toHaveValue("ada@example.com");
      expect(screen.getByLabelText("Email")).toHaveAttribute(
        "autocomplete",
        "username",
      );
      expect(screen.getByLabelText("Password")).toHaveAttribute(
        "placeholder",
        "Enter your password",
      );
      expect(
        screen.getByText(
          "By continuing, you agree to receive a one-time verification email.",
        ),
      ).toBeInTheDocument();
      expect(
        screen.queryByText(
          "We'll email you a 6-digit sign-in code. New here? This creates your account.",
        ),
      ).not.toBeInTheDocument();
      expect(
        screen.queryByRole("button", { name: "Sign in with password instead" }),
      ).not.toBeInTheDocument();

      await userEvent.type(screen.getByLabelText("Password"), "secret");
      await userEvent.click(
        screen.getByRole("button", {
          name: "Sign in with a verification code",
        }),
      );
      expect(screen.getByLabelText("Email")).toHaveValue("ada@example.com");
      expect(screen.queryByLabelText("Password")).not.toBeInTheDocument();
      expect(
        screen.getByText(
          "We'll email you a 6-digit sign-in code. New here? This creates your account.",
        ),
      ).toBeInTheDocument();

      await switchToPassword();
      expect(screen.getByLabelText("Password")).toHaveValue("");
    });

    test("keeps the account status banner across a mode switch and focuses the new step", async () => {
      render(<ContinueWithEmailPage initialStatus="All devices signed out." />);
      expect(screen.getByRole("status")).toHaveTextContent(
        "All devices signed out.",
      );
      expect(screen.getByLabelText("Email")).toHaveFocus();

      await switchToPassword();
      expect(screen.getByRole("status")).toHaveTextContent(
        "All devices signed out.",
      );
      expect(screen.getByLabelText("Email")).toHaveFocus();

      await userEvent.click(
        screen.getByRole("button", {
          name: "Sign in with a verification code",
        }),
      );
      expect(screen.getByRole("status")).toHaveTextContent(
        "All devices signed out.",
      );
      expect(screen.getByLabelText("Email")).toHaveFocus();
    });

    test("focuses the password field when the email is already known", async () => {
      render(<ContinueWithEmailPage />);
      await userEvent.type(screen.getByLabelText("Email"), "ada@example.com");

      await switchToPassword();
      expect(screen.getByLabelText("Password")).toHaveFocus();
    });
  });
});
