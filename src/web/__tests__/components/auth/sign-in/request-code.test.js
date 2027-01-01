/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/auth/sign-in/sign-in-mocks";

import "@testing-library/jest-dom";

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ContinueWithEmailPage from "@/components/auth/ContinueWithEmailPage";
import { navigateTo } from "@/lib/shared/navigation";
import {
  resetSignInForm,
  submitForm,
  requestEmailAuthCode,
  EVENT_NEXT,
  sendCode,
  CODE_SENT_MESSAGE,
  verifyEmailAuthCode,
} from "@/__tests__/components/auth/sign-in/sign-in-form";

describe("ContinueWithEmailPage", () => {
  beforeEach(resetSignInForm);

  describe("code mode", () => {
    test("renders the branded email step with the site header", () => {
      render(<ContinueWithEmailPage />);

      expect(screen.getByRole("banner")).toBeInTheDocument();
      expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute(
        "href",
        "/login",
      );
      expect(screen.getByRole("img", { name: "Releviz" })).toHaveClass(
        "brand-logo--auth",
      );
      expect(
        screen.getByRole("heading", { name: "Welcome to Releviz" }),
      ).toBeInTheDocument();
      expect(
        screen.getByText("Enter your email to sign in or create your account"),
      ).toBeInTheDocument();
      expect(
        screen.getByText(
          "We'll email you a 6-digit sign-in code. New here? This creates your account.",
        ),
      ).toBeInTheDocument();
      expect(
        screen.getByText(
          "By continuing, you agree to receive a one-time verification email.",
        ),
      ).toBeInTheDocument();
      expect(screen.getByLabelText("Email")).toHaveAttribute(
        "placeholder",
        "you@email.com",
      );
      expect(screen.getByLabelText("Email").closest("form")).toHaveAttribute(
        "novalidate",
      );
      expect(screen.queryByLabelText("Password")).not.toBeInTheDocument();
    });

    test("keeps the submit disabled until the email is valid and rejects invalid submits", async () => {
      render(<ContinueWithEmailPage />);
      const email = screen.getByLabelText("Email");
      const submit = screen.getByRole("button", { name: "Continue" });

      expect(submit).toBeDisabled();
      await userEvent.type(email, "ada@example");
      expect(submit).toBeDisabled();

      submitForm(email);
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Please enter a valid email address.",
      );
      expect(email).toHaveAttribute("aria-invalid", "true");
      expect(requestEmailAuthCode).not.toHaveBeenCalled();

      await userEvent.type(email, ".com");
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(submit).toBeEnabled();
    });

    test("requests a code for an event destination and verifies it", async () => {
      render(<ContinueWithEmailPage next={EVENT_NEXT} />);

      const codeInput = await sendCode();
      expect(requestEmailAuthCode).toHaveBeenCalledWith({
        email: "ada@example.com",
        next: EVENT_NEXT,
        source: "event_registration",
        event: "ABC123",
      });
      expect(screen.getByRole("status")).toHaveTextContent(CODE_SENT_MESSAGE);
      expect(
        screen.getByRole("heading", { name: "Verify Your Identity" }),
      ).toBeInTheDocument();
      expect(
        screen.getByText(
          "Enter the 6-digit code from your email to continue signing in or setting up your account.",
        ),
      ).toBeInTheDocument();
      expect(screen.getByText("Sending to")).toBeInTheDocument();
      expect(screen.getByText("ada@example.com").tagName).toBe("STRONG");
      expect(
        screen.queryByText(
          "By continuing, you agree to receive a one-time verification email.",
        ),
      ).not.toBeInTheDocument();
      expect(codeInput).toHaveAttribute("inputmode", "numeric");
      expect(codeInput).toHaveAttribute("autocomplete", "one-time-code");
      expect(codeInput).toHaveAttribute("placeholder", "000000");
      expect(codeInput).toHaveAttribute("maxlength", "6");

      const submit = screen.getByRole("button", { name: "Continue" });
      await userEvent.type(codeInput, "12ab34");
      expect(codeInput).toHaveValue("1234");
      expect(submit).toBeDisabled();
      await userEvent.type(codeInput, "56");
      expect(submit).toBeEnabled();

      await userEvent.click(submit);
      await waitFor(() =>
        expect(verifyEmailAuthCode).toHaveBeenCalledWith({
          email: "ada@example.com",
          code: "123456",
        }),
      );
      expect(navigateTo).toHaveBeenCalledWith(EVENT_NEXT);

      submitForm(codeInput);
      expect(verifyEmailAuthCode).toHaveBeenCalledTimes(1);
      await userEvent.click(
        screen.getByRole("button", { name: "Resend code" }),
      );
      expect(requestEmailAuthCode).toHaveBeenCalledTimes(1);
    });

    test("uses the login source for non-event destinations and skips the info alert without a message", async () => {
      requestEmailAuthCode.mockResolvedValue({});
      render(<ContinueWithEmailPage />);

      await sendCode();
      expect(requestEmailAuthCode).toHaveBeenCalledWith({
        email: "ada@example.com",
        next: "/dashboard",
        source: "login",
      });
      expect(screen.queryByRole("status")).not.toBeInTheDocument();
    });

    test("tolerates an empty response body when requesting a code", async () => {
      requestEmailAuthCode.mockResolvedValue(undefined);
      render(<ContinueWithEmailPage />);

      await sendCode();
      expect(screen.queryByRole("status")).not.toBeInTheDocument();
    });
  });
});
