/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/site/support/page-mocks";

import "@testing-library/jest-dom";

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import RecoverAccountPage from "@/app/recover/page";
import { confirmPasswordReset, requestPasswordResetCode } from "@/lib/api/auth";
import { navigateTo } from "@/lib/shared/navigation";
import { resetPages } from "@/__tests__/components/site/support/pages";

describe("app pages", () => {
  beforeEach(resetPages);

  test("Account recovery requests a code, validates passwords, and resets", async () => {
    requestPasswordResetCode.mockResolvedValue({ message: "sent" });
    confirmPasswordReset.mockResolvedValue({ message: "reset" });
    const recovery = render(<RecoverAccountPage />);
    const email = screen.getByLabelText("Email");
    const sendResetCode = screen.getByRole("button", {
      name: "Send reset code",
    });

    expect(sendResetCode).toBeDisabled();
    await userEvent.type(email, "   ");
    expect(sendResetCode).toBeDisabled();
    await userEvent.clear(email);
    await userEvent.type(email, "ada@example");
    expect(sendResetCode).toBeDisabled();
    await userEvent.click(sendResetCode);
    await userEvent.type(email, "{Enter}");
    expect(requestPasswordResetCode).not.toHaveBeenCalled();

    await userEvent.type(email, ".com");
    expect(sendResetCode).toBeEnabled();
    await userEvent.click(sendResetCode);
    await waitFor(() =>
      expect(requestPasswordResetCode).toHaveBeenCalledWith({
        email: "ada@example.com",
      }),
    );
    expect(
      await screen.findByText(
        "If an account exists for that email, a reset code has been sent. Check your inbox.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toBeDisabled();

    await userEvent.type(screen.getByLabelText("Reset code"), "123456");
    await userEvent.type(screen.getByLabelText("New password"), "password456");
    await userEvent.type(
      screen.getByLabelText("Confirm new password"),
      "different456",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Reset password" }),
    );
    expect(screen.getByText("Passwords do not match.")).toBeInTheDocument();
    expect(confirmPasswordReset).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Confirm new password"), {
      target: { value: "password456" },
    });
    await userEvent.click(
      screen.getByRole("button", { name: "Reset password" }),
    );
    await waitFor(() =>
      expect(confirmPasswordReset).toHaveBeenCalledWith({
        email: "ada@example.com",
        code: "123456",
        password: "password456",
        passwordConfirm: "password456",
      }),
    );
    expect(navigateTo).toHaveBeenCalledWith("/login?status=password-reset");

    await userEvent.click(
      screen.getByRole("button", { name: "Use a different email" }),
    );
    expect(screen.getByLabelText("Email")).not.toBeDisabled();
    expect(screen.queryByLabelText("Reset code")).not.toBeInTheDocument();
    recovery.unmount();

    requestPasswordResetCode.mockRejectedValueOnce(new Error("No request"));
    const requestFailure = render(<RecoverAccountPage />);
    await userEvent.type(screen.getByLabelText("Email"), "ada@example.com");
    await userEvent.click(
      screen.getByRole("button", { name: "Send reset code" }),
    );
    expect(await screen.findByText("No request")).toBeInTheDocument();
    requestFailure.unmount();

    requestPasswordResetCode.mockRejectedValueOnce(new Error());
    const genericRequestFailure = render(<RecoverAccountPage />);
    await userEvent.type(screen.getByLabelText("Email"), "ada@example.com");
    await userEvent.click(
      screen.getByRole("button", { name: "Send reset code" }),
    );
    expect(
      await screen.findByText("Unable to request a reset code."),
    ).toBeInTheDocument();
    genericRequestFailure.unmount();

    requestPasswordResetCode.mockResolvedValueOnce({ message: "sent" });
    confirmPasswordReset.mockRejectedValueOnce(new Error("Bad reset"));
    const resetFailure = render(<RecoverAccountPage />);
    await userEvent.type(screen.getByLabelText("Email"), "ada@example.com");
    await userEvent.click(
      screen.getByRole("button", { name: "Send reset code" }),
    );
    await userEvent.type(await screen.findByLabelText("Reset code"), "000000");
    await userEvent.type(screen.getByLabelText("New password"), "password456");
    await userEvent.type(
      screen.getByLabelText("Confirm new password"),
      "password456",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Reset password" }),
    );
    expect(await screen.findByText("Bad reset")).toBeInTheDocument();
    resetFailure.unmount();

    requestPasswordResetCode.mockResolvedValueOnce({ message: "sent" });
    confirmPasswordReset.mockRejectedValueOnce(new Error());
    render(<RecoverAccountPage />);
    await userEvent.type(screen.getByLabelText("Email"), "ada@example.com");
    await userEvent.click(
      screen.getByRole("button", { name: "Send reset code" }),
    );
    await userEvent.type(await screen.findByLabelText("Reset code"), "000000");
    await userEvent.type(screen.getByLabelText("New password"), "password456");
    await userEvent.type(
      screen.getByLabelText("Confirm new password"),
      "password456",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Reset password" }),
    );
    expect(
      await screen.findByText("Unable to reset your password."),
    ).toBeInTheDocument();
  });
});
