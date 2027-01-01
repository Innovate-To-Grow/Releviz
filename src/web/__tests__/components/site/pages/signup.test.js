/**
 * @jest-environment jsdom
 */

import { route } from "@/__tests__/components/site/support/page-mocks";

import "@testing-library/jest-dom";

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useAuth } from "@/components/auth/AuthContext";
import SignupPage from "@/app/signup/page";
import { navigateTo } from "@/lib/shared/navigation";
import { resetPages } from "@/__tests__/components/site/support/pages";

describe("app pages", () => {
  beforeEach(resetPages);

  test("Signup route uses the same passwordless email flow", async () => {
    const requestEmailAuthCode = jest.fn().mockResolvedValue({});
    const verifyEmailAuthCode = jest.fn().mockResolvedValue({});
    useAuth.mockReturnValue({
      requestEmailAuthCode,
      verifyEmailAuthCode,
      loading: false,
    });
    render(<SignupPage />);

    expect(screen.queryByLabelText("First name")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Password")).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Email"), "ada@example.com");
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(requestEmailAuthCode).toHaveBeenCalledWith({
      email: "ada@example.com",
      next: "/dashboard",
      source: "login",
    });
    await userEvent.type(
      await screen.findByLabelText("Verification Code"),
      "123456",
    );
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));
    await waitFor(() => expect(navigateTo).toHaveBeenCalledWith("/dashboard"));
  });

  test("Signup preserves the intended destination through unified verification", async () => {
    const requestEmailAuthCode = jest.fn().mockResolvedValue({});
    const verifyEmailAuthCode = jest.fn().mockResolvedValue({});
    useAuth.mockReturnValue({
      requestEmailAuthCode,
      verifyEmailAuthCode,
      loading: false,
    });
    route.searchParams = new URLSearchParams("next=/event?code=ABC123");
    render(<SignupPage />);

    await userEvent.type(screen.getByLabelText("Email"), "ada@example.com");
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));
    await userEvent.type(
      await screen.findByLabelText("Verification Code"),
      "123456",
    );
    await userEvent.click(screen.getByRole("button", { name: "Continue" }));

    await waitFor(() =>
      expect(navigateTo).toHaveBeenCalledWith("/event?code=ABC123"),
    );
  });
});
