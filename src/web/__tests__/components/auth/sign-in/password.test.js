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
  switchToPassword,
  submitForm,
  login,
  EVENT_NEXT,
} from "@/__tests__/components/auth/sign-in/sign-in-form";

describe("ContinueWithEmailPage", () => {
  beforeEach(resetSignInForm);

  describe("password mode", () => {
    test("validates both fields before signing in", async () => {
      render(<ContinueWithEmailPage />);
      const password = await switchToPassword();
      const submit = screen.getByRole("button", { name: "Sign In" });

      expect(submit).toBeDisabled();
      expect(password.closest("form")).toHaveAttribute("novalidate");
      submitForm(password);
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Please enter your email.",
      );
      expect(screen.getByLabelText("Email")).toHaveAttribute(
        "aria-invalid",
        "true",
      );

      await userEvent.type(screen.getByLabelText("Email"), "ada@example.com");
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      submitForm(password);
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Please enter your password.",
      );
      expect(password).toHaveAttribute("aria-invalid", "true");
      expect(login).not.toHaveBeenCalled();

      await userEvent.type(password, "hunter22");
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      expect(submit).toBeEnabled();
      await userEvent.click(submit);

      await waitFor(() =>
        expect(login).toHaveBeenCalledWith({
          email: "ada@example.com",
          password: "hunter22",
        }),
      );
      expect(navigateTo).toHaveBeenCalledWith("/dashboard");

      submitForm(password);
      expect(login).toHaveBeenCalledTimes(1);
    });

    test("sends a new account to profile completion after a password sign-in", async () => {
      login.mockResolvedValue({ next_step: "complete_profile" });
      render(<ContinueWithEmailPage next={EVENT_NEXT} />);

      await userEvent.type(screen.getByLabelText("Email"), "ada@example.com");
      await userEvent.type(await switchToPassword(), "hunter22");
      await userEvent.click(screen.getByRole("button", { name: "Sign In" }));

      await waitFor(() =>
        expect(navigateTo).toHaveBeenCalledWith(
          "/settings?complete_profile=1&next=%2Fevent%3Fcode%3DABC123",
        ),
      );
    });

    test("reports sign-in failures with a fallback message", async () => {
      login
        .mockRejectedValueOnce(new Error("Invalid credentials."))
        .mockRejectedValueOnce(new Error(""));
      render(<ContinueWithEmailPage />);

      const password = await switchToPassword();
      await userEvent.type(screen.getByLabelText("Email"), "ada@example.com");
      await userEvent.type(password, "wrong");
      await userEvent.click(screen.getByRole("button", { name: "Sign In" }));
      expect(await screen.findByRole("alert")).toHaveTextContent(
        "Invalid credentials.",
      );

      await userEvent.type(password, "!");
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      await userEvent.click(screen.getByRole("button", { name: "Sign In" }));
      expect(await screen.findByRole("alert")).toHaveTextContent(
        "Unable to sign in.",
      );
      expect(navigateTo).not.toHaveBeenCalled();
    });

    test("links to account recovery, carrying a non-default destination", async () => {
      const plain = render(<ContinueWithEmailPage />);
      await switchToPassword();
      expect(
        screen.getByRole("link", { name: "Forgot password?" }),
      ).toHaveAttribute("href", "/recover");
      plain.unmount();

      render(<ContinueWithEmailPage next={EVENT_NEXT} />);
      await switchToPassword();
      expect(
        screen.getByRole("link", { name: "Forgot password?" }),
      ).toHaveAttribute("href", "/recover?next=%2Fevent%3Fcode%3DABC123");
    });
  });
});
