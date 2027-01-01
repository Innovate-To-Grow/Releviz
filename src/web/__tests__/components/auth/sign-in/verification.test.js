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
  verifyEmailAuthCode,
  EVENT_NEXT,
  sendCode,
  requestEmailAuthCode,
  CODE_SENT_MESSAGE,
} from "@/__tests__/components/auth/sign-in/sign-in-form";

describe("ContinueWithEmailPage", () => {
  beforeEach(resetSignInForm);

  describe("code mode", () => {
    test("preserves an event destination while a new account completes its profile", async () => {
      verifyEmailAuthCode.mockResolvedValue({
        requires_profile_completion: true,
      });
      render(<ContinueWithEmailPage next={EVENT_NEXT} />);

      await userEvent.type(await sendCode("new@example.com"), "654321");
      await userEvent.click(screen.getByRole("button", { name: "Continue" }));

      await waitFor(() =>
        expect(navigateTo).toHaveBeenCalledWith(
          "/settings?complete_profile=1&next=%2Fevent%3Fcode%3DABC123",
        ),
      );
    });

    test("reports verification failures with a fallback message", async () => {
      verifyEmailAuthCode
        .mockRejectedValueOnce(new Error("Code expired"))
        .mockRejectedValueOnce(new Error(""));
      render(<ContinueWithEmailPage />);

      await userEvent.type(await sendCode(), "123456");
      await userEvent.click(screen.getByRole("button", { name: "Continue" }));
      expect(await screen.findByRole("alert")).toHaveTextContent(
        "Code expired",
      );
      expect(screen.queryByRole("status")).not.toBeInTheDocument();

      await userEvent.click(screen.getByRole("button", { name: "Continue" }));
      await waitFor(() =>
        expect(screen.getByRole("alert")).toHaveTextContent(
          "Unable to verify the code.",
        ),
      );
      expect(navigateTo).not.toHaveBeenCalled();
    });

    test("resends the code and replaces the info message", async () => {
      requestEmailAuthCode
        .mockResolvedValueOnce({ message: CODE_SENT_MESSAGE, resend_after: 0 })
        .mockResolvedValueOnce({
          message: "A new code is on its way.",
          resend_after: 0,
        });
      render(<ContinueWithEmailPage next={EVENT_NEXT} />);

      await sendCode();
      await userEvent.click(
        screen.getByRole("button", { name: "Resend code" }),
      );

      await waitFor(() =>
        expect(screen.getByRole("status")).toHaveTextContent(
          "A new code is on its way.",
        ),
      );
      expect(screen.queryByText(CODE_SENT_MESSAGE)).not.toBeInTheDocument();
      expect(requestEmailAuthCode).toHaveBeenCalledTimes(2);
      expect(requestEmailAuthCode).toHaveBeenLastCalledWith({
        email: "ada@example.com",
        next: EVENT_NEXT,
        source: "event_registration",
        event: "ABC123",
      });
      expect(screen.getByLabelText("Verification Code")).toBeInTheDocument();
    });

    test("surfaces a throttled resend and stays on the code step", async () => {
      requestEmailAuthCode
        .mockResolvedValueOnce({ message: CODE_SENT_MESSAGE, resend_after: 0 })
        .mockRejectedValueOnce(
          new Error("Too many verification attempts. Please try again later."),
        );
      render(<ContinueWithEmailPage />);

      await sendCode();
      await userEvent.click(
        screen.getByRole("button", { name: "Resend code" }),
      );

      expect(await screen.findByRole("alert")).toHaveTextContent(
        "Too many verification attempts. Please try again later.",
      );
      expect(screen.queryByRole("status")).not.toBeInTheDocument();
      expect(screen.getByLabelText("Verification Code")).toBeInTheDocument();
      expect(screen.getByText("ada@example.com").tagName).toBe("STRONG");
    });

    test("returns to the email step with the address preserved", async () => {
      render(<ContinueWithEmailPage />);

      await userEvent.type(await sendCode(), "123");
      await userEvent.click(screen.getByRole("button", { name: "Back" }));

      expect(screen.getByLabelText("Email")).toHaveValue("ada@example.com");
      expect(
        screen.getByRole("heading", { name: "Welcome to Releviz" }),
      ).toBeInTheDocument();
      expect(
        screen.queryByLabelText("Verification Code"),
      ).not.toBeInTheDocument();
      expect(screen.queryByRole("status")).not.toBeInTheDocument();

      await userEvent.click(screen.getByRole("button", { name: "Continue" }));
      expect(await screen.findByLabelText("Verification Code")).toHaveValue("");
    });

    test("reports delivery failures with a fallback message", async () => {
      requestEmailAuthCode
        .mockRejectedValueOnce(new Error("Email unavailable"))
        .mockRejectedValueOnce(new Error(""));
      render(<ContinueWithEmailPage />);

      await userEvent.type(screen.getByLabelText("Email"), "ada@example.com");
      await userEvent.click(screen.getByRole("button", { name: "Continue" }));
      expect(await screen.findByRole("alert")).toHaveTextContent(
        "Email unavailable",
      );
      expect(screen.getByLabelText("Email")).toBeInTheDocument();

      await userEvent.click(screen.getByRole("button", { name: "Continue" }));
      await waitFor(() =>
        expect(screen.getByRole("alert")).toHaveTextContent(
          "Unable to send a verification code.",
        ),
      );
      expect(
        screen.queryByLabelText("Verification Code"),
      ).not.toBeInTheDocument();
    });
  });
});
