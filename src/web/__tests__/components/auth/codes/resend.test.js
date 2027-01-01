/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/auth/sign-in/sign-in-mocks";

import "@testing-library/jest-dom";

import { screen } from "@testing-library/react";
import {
  resetSignInForm,
  requestEmailAuthCode,
  CODE_SENT_MESSAGE,
  submitForm,
} from "@/__tests__/components/auth/sign-in/sign-in-form";
import { render, fireEvent, act } from "@testing-library/react";
import ContinueWithEmailPage from "@/components/auth/ContinueWithEmailPage";
beforeEach(resetSignInForm);
afterEach(() => jest.useRealTimers());

describe("ContinueWithEmailPage", () => {
  test("counts down successful requests while code verification stays available", async () => {
    jest.useFakeTimers();
    requestEmailAuthCode.mockResolvedValueOnce({
      message: CODE_SENT_MESSAGE,
      resend_after: 60,
    });
    render(<ContinueWithEmailPage />);
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "ada@example.com" },
    });
    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: "Continue" })),
    );

    expect(
      screen.getByRole("button", { name: "Resend code in 60s" }),
    ).toBeDisabled();
    expect(
      screen.getByText(/Check your spam or junk folder/),
    ).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Verification Code"), {
      target: { value: "123456" },
    });
    expect(screen.getByRole("button", { name: "Continue" })).toBeEnabled();
    act(() => jest.advanceTimersByTime(59000));
    expect(
      screen.getByRole("button", { name: "Resend code in 1s" }),
    ).toBeDisabled();
    act(() => jest.advanceTimersByTime(1000));
    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: "Resend code" })),
    );
    expect(requestEmailAuthCode).toHaveBeenCalledTimes(2);
  });

  test("uses a throttled request's wait without blocking another email or losing the first wait", async () => {
    jest.useFakeTimers();
    requestEmailAuthCode.mockRejectedValueOnce(
      Object.assign(new Error("Please wait."), {
        status: 429,
        retryAfterSeconds: 125,
      }),
    );
    render(<ContinueWithEmailPage />);
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "ada@example.com" },
    });
    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: "Continue" })),
    );
    expect(
      screen.getByRole("button", { name: "Resend code in 125s" }),
    ).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Verification Code"), {
      target: { value: "123456" },
    });
    expect(screen.getByRole("button", { name: "Continue" })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(
      screen.getByRole("button", { name: "Request code in 125s" }),
    ).toBeDisabled();
    submitForm(screen.getByLabelText("Email"));
    expect(requestEmailAuthCode).toHaveBeenCalledTimes(1);
    fireEvent.click(
      screen.getByRole("button", { name: "Enter a code you already have" }),
    );
    expect(screen.getByLabelText("Verification Code")).toHaveValue("");
    expect(
      screen.getByRole("button", { name: "Resend code in 125s" }),
    ).toBeDisabled();
    expect(requestEmailAuthCode).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    fireEvent.click(
      screen.getByRole("button", { name: "Sign in with password instead" }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Sign in with a verification code" }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Enter a code you already have" }),
    );
    expect(screen.getByLabelText("Verification Code")).toBeInTheDocument();
    expect(requestEmailAuthCode).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "bob@example.com" },
    });
    expect(screen.getByRole("button", { name: "Continue" })).toBeEnabled();
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: " ADA@EXAMPLE.COM " },
    });
    expect(
      screen.getByRole("button", { name: "Request code in 125s" }),
    ).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "bob@example.com" },
    });
    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: "Continue" })),
    );
    expect(requestEmailAuthCode).toHaveBeenLastCalledWith(
      expect.objectContaining({ email: "bob@example.com" }),
    );
    expect(screen.getByRole("button", { name: "Resend code" })).toBeEnabled();
    expect(screen.getByLabelText("Verification Code")).toHaveValue("");
  });

  test("a resend throttle restarts the wait and fallback timing handles older servers", async () => {
    jest.useFakeTimers();
    requestEmailAuthCode
      .mockResolvedValueOnce({ message: CODE_SENT_MESSAGE, resend_after: 0 })
      .mockRejectedValueOnce(
        Object.assign(new Error("Please wait."), { status: 429 }),
      );
    render(<ContinueWithEmailPage />);
    fireEvent.change(screen.getByLabelText("Email"), {
      target: { value: "ada@example.com" },
    });
    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: "Continue" })),
    );
    await act(async () =>
      fireEvent.click(screen.getByRole("button", { name: "Resend code" })),
    );
    expect(
      screen.getByRole("button", { name: "Resend code in 60s" }),
    ).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Resend code in 60s" }));
    expect(requestEmailAuthCode).toHaveBeenCalledTimes(2);
  });
});
