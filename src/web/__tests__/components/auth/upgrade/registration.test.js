/**
 * @jest-environment jsdom
 */

import {
  startTemporaryUpgradeRegistration,
  verifySignup,
} from "@/__tests__/components/auth/upgrade/signup-mocks";

import "@testing-library/jest-dom";

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import SignupPage from "@/app/signup/page";
import { navigateTo } from "@/lib/shared/navigation";
import {
  resetRegistration,
  fillDetails,
} from "@/__tests__/components/auth/upgrade/registration";

describe("temporary-account upgrade registration", () => {
  beforeEach(resetRegistration);

  test("rejects mismatched passwords and reports registration failures", async () => {
    startTemporaryUpgradeRegistration.mockRejectedValueOnce(
      new Error("Email already registered"),
    );
    render(<SignupPage />);
    await fillDetails();
    await userEvent.type(
      screen.getByLabelText("Confirm password"),
      "different",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Send verification code" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Passwords do not match.",
    );
    expect(startTemporaryUpgradeRegistration).not.toHaveBeenCalled();

    await userEvent.clear(screen.getByLabelText("Confirm password"));
    await userEvent.type(
      screen.getByLabelText("Confirm password"),
      "password123",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Send verification code" }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Email already registered",
    );
    expect(screen.getByLabelText("First name")).toBeInTheDocument();
  });

  test("sends verified accounts to profile completion or the requested page and reports bad codes", async () => {
    verifySignup
      .mockRejectedValueOnce(new Error("Code expired"))
      .mockResolvedValueOnce({ next_step: "complete_profile" })
      .mockResolvedValueOnce({});
    render(<SignupPage />);
    await fillDetails();
    await userEvent.type(
      screen.getByLabelText("Confirm password"),
      "password123",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Send verification code" }),
    );
    const code = await screen.findByLabelText("Verification code");
    await userEvent.type(code, "111111");
    const verify = screen.getByRole("button", { name: "Verify and continue" });
    await userEvent.click(verify);
    expect(await screen.findByRole("alert")).toHaveTextContent("Code expired");
    await userEvent.click(verify);
    await waitFor(() =>
      expect(navigateTo).toHaveBeenCalledWith(
        "/settings?complete_profile=1&next=%2Fevent%3Fcode%3DABC123",
      ),
    );
    await userEvent.click(verify);
    await waitFor(() =>
      expect(navigateTo).toHaveBeenLastCalledWith("/event?code=ABC123"),
    );
  });
});
