/**
 * @jest-environment jsdom
 */

import { route } from "@/__tests__/components/site/support/page-mocks";

import "@testing-library/jest-dom";

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useAuth } from "@/components/auth/AuthContext";
import LoginPage from "@/app/login/page";
import SignupPage from "@/app/signup/page";
import { navigateTo } from "@/lib/shared/navigation";
import { resetPages } from "@/__tests__/components/site/support/pages";

describe("app pages", () => {
  beforeEach(resetPages);

  test("Login uses the unified email flow and sanitizes next", async () => {
    const requestEmailAuthCode = jest.fn().mockResolvedValue({});
    const verifyEmailAuthCode = jest.fn().mockResolvedValue({});
    useAuth.mockReturnValue({ requestEmailAuthCode, verifyEmailAuthCode });
    route.searchParams = new URLSearchParams("next=//evil.example");
    const firstLogin = render(<LoginPage />);
    await userEvent.type(screen.getByLabelText("Email"), "ada@example.com");
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));
    await userEvent.type(
      await screen.findByLabelText("Verification Code"),
      "123456",
    );
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));
    await waitFor(() => expect(navigateTo).toHaveBeenCalledWith("/dashboard"));
    expect(verifyEmailAuthCode).toHaveBeenCalledWith({
      email: "ada@example.com",
      code: "123456",
    });

    firstLogin.unmount();
    requestEmailAuthCode.mockRejectedValueOnce(new Error("No code"));
    render(<LoginPage />);
    await userEvent.type(screen.getByLabelText("Email"), "ada@example.com");
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText("No code")).toBeInTheDocument();
  });

  test("Login and signup hide authentication forms while hydrating the session", () => {
    useAuth.mockReturnValue({
      loading: true,
      requestEmailAuthCode: jest.fn(),
      verifyEmailAuthCode: jest.fn(),
    });
    const login = render(<LoginPage />);
    expect(screen.queryByLabelText("Email")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Checking your session…",
    );
    login.unmount();

    useAuth.mockReturnValue({
      loading: true,
      requestEmailAuthCode: jest.fn(),
      verifyEmailAuthCode: jest.fn(),
    });
    render(<SignupPage />);
    expect(screen.queryByLabelText("Email")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Checking your session…",
    );
  });

  test("Login preserves next and sends new accounts to profile completion", async () => {
    const requestEmailAuthCode = jest.fn().mockResolvedValue({});
    const verifyEmailAuthCode = jest
      .fn()
      .mockResolvedValueOnce({})
      .mockResolvedValueOnce({ next_step: "complete_profile" });
    useAuth.mockReturnValue({ requestEmailAuthCode, verifyEmailAuthCode });
    route.searchParams = new URLSearchParams("next=/event?code=ABC123");
    const firstLogin = render(<LoginPage />);
    await userEvent.type(screen.getByLabelText("Email"), "ada@example.com");
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));
    await userEvent.type(
      await screen.findByLabelText("Verification Code"),
      "123456",
    );
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(navigateTo).toHaveBeenCalledWith("/event?code=ABC123");
    firstLogin.unmount();

    route.searchParams = new URLSearchParams();
    render(<LoginPage />);
    await userEvent.type(screen.getByLabelText("Email"), "new@example.com");
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));
    await userEvent.type(
      await screen.findByLabelText("Verification Code"),
      "654321",
    );
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));
    await waitFor(() =>
      expect(navigateTo).toHaveBeenCalledWith(
        "/settings?complete_profile=1&next=%2Fdashboard",
      ),
    );
  });

  test("Login shows account lifecycle status messages", () => {
    useAuth.mockReturnValue({
      requestEmailAuthCode: jest.fn(),
      verifyEmailAuthCode: jest.fn(),
    });
    route.searchParams = new URLSearchParams("status=password-reset");
    const reset = render(<LoginPage />);
    expect(
      screen.getByText("Password reset complete. Continue with your email."),
    ).toBeInTheDocument();
    reset.unmount();

    route.searchParams = new URLSearchParams("status=password-changed");
    const changed = render(<LoginPage />);
    expect(
      screen.getByText(
        "Password changed. Continue with your email on this device.",
      ),
    ).toBeInTheDocument();
    changed.unmount();

    route.searchParams = new URLSearchParams("status=signed-out-all");
    const signedOut = render(<LoginPage />);
    expect(
      screen.getByText("All devices have been signed out."),
    ).toBeInTheDocument();
    signedOut.unmount();

    route.searchParams = new URLSearchParams("status=account-deleted");
    render(<LoginPage />);
    expect(
      screen.getByText("Your account has been deleted."),
    ).toBeInTheDocument();
  });
});
