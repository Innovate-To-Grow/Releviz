/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/auth/sign-in/sign-in-mocks";

import "@testing-library/jest-dom";

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ContinueWithEmailPage from "@/components/auth/ContinueWithEmailPage";
import {
  resetSignInForm,
  requestEmailAuthCode,
  CODE_SENT_MESSAGE,
  sendCode,
  verifyEmailAuthCode,
} from "@/__tests__/components/auth/sign-in/sign-in-form";

describe("ContinueWithEmailPage", () => {
  beforeEach(resetSignInForm);

  describe("mode switching", () => {
    test("locks navigation while a code request is in flight", async () => {
      let finishRequest;
      requestEmailAuthCode.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            finishRequest = resolve;
          }),
      );
      render(<ContinueWithEmailPage />);

      await userEvent.type(screen.getByLabelText("Email"), "ada@example.com");
      await userEvent.click(screen.getByRole("button", { name: "Continue" }));
      expect(
        await screen.findByRole("button", { name: "Sending code..." }),
      ).toBeDisabled();
      expect(
        screen.getByRole("button", { name: "Sign in with password instead" }),
      ).toBeDisabled();

      finishRequest({ message: CODE_SENT_MESSAGE, resend_after: 0 });
      expect(await screen.findByLabelText("Verification Code")).toHaveFocus();
      expect(screen.getByRole("button", { name: "Resend code" })).toBeEnabled();
      expect(screen.getByRole("button", { name: "Back" })).toBeEnabled();
    });

    test("locks the code step while a resend is in flight and keeps the sent address", async () => {
      let finishResend;
      requestEmailAuthCode
        .mockResolvedValueOnce({ message: CODE_SENT_MESSAGE, resend_after: 0 })
        .mockImplementationOnce(
          () =>
            new Promise((resolve) => {
              finishResend = resolve;
            }),
        );
      render(<ContinueWithEmailPage />);

      await sendCode();
      await userEvent.click(
        screen.getByRole("button", { name: "Resend code" }),
      );
      await waitFor(() =>
        expect(screen.getByRole("button", { name: "Back" })).toBeDisabled(),
      );
      expect(
        screen.getByRole("button", { name: "Resend code" }),
      ).toBeDisabled();

      finishResend({ message: "A new code is on its way.", resend_after: 0 });
      await screen.findByText("A new code is on its way.");
      expect(screen.getByRole("button", { name: "Back" })).toBeEnabled();

      await userEvent.click(screen.getByRole("button", { name: "Back" }));
      const emailField = screen.getByLabelText("Email");
      expect(emailField).toHaveFocus();
      await userEvent.clear(emailField);
      await userEvent.type(emailField, "bob@example.com");
      await userEvent.click(screen.getByRole("button", { name: "Continue" }));
      await userEvent.type(
        await screen.findByLabelText("Verification Code"),
        "654321",
      );
      expect(screen.getByText("bob@example.com").tagName).toBe("STRONG");
      await userEvent.click(screen.getByRole("button", { name: "Continue" }));
      await waitFor(() =>
        expect(verifyEmailAuthCode).toHaveBeenCalledWith({
          email: "bob@example.com",
          code: "654321",
        }),
      );
    });

    test("clears a stale verification error while the code is retyped", async () => {
      verifyEmailAuthCode.mockRejectedValueOnce(new Error("Code expired"));
      render(<ContinueWithEmailPage />);

      const codeField = await sendCode();
      await userEvent.type(codeField, "123456");
      await userEvent.click(screen.getByRole("button", { name: "Continue" }));
      expect(await screen.findByRole("alert")).toHaveTextContent(
        "Code expired",
      );

      await userEvent.clear(codeField);
      await userEvent.type(codeField, "7");
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(codeField).toHaveValue("7");
    });
  });
});
