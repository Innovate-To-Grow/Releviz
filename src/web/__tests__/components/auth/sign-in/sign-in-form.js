import { fireEvent, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useAuth } from "@/components/auth/AuthContext";

export const login = jest.fn();

export const requestEmailAuthCode = jest.fn();

export const verifyEmailAuthCode = jest.fn();

export const CODE_SENT_MESSAGE = "Check your email for a verification code.";

export const EVENT_NEXT = "/event?code=ABC123";

export const submitForm = (control) =>
  fireEvent.submit(control.closest("form"));

export async function sendCode(email = "ada@example.com") {
  await userEvent.type(screen.getByLabelText("Email"), email);
  await userEvent.click(screen.getByRole("button", { name: "Continue" }));
  return screen.findByLabelText("Verification Code");
}

export async function switchToPassword() {
  await userEvent.click(
    screen.getByRole("button", { name: "Sign in with password instead" }),
  );
  return screen.getByLabelText("Password");
}

export const resetSignInForm = () => {
  jest.clearAllMocks();
  login.mockResolvedValue({});
  requestEmailAuthCode.mockResolvedValue({
    message: CODE_SENT_MESSAGE,
    resend_after: 0,
  });
  verifyEmailAuthCode.mockResolvedValue({});
  useAuth.mockReturnValue({
    user: null,
    loading: false,
    login,
    requestEmailAuthCode,
    verifyEmailAuthCode,
  });
};
