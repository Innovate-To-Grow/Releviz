import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { requestAccountDeletionCode } from "@/lib/api/auth";

export async function checkPasswordChange(changePassword) {
  const passwordForm = screen
    .getByRole("heading", { name: "Change password" })
    .closest("form");
  const passwordDetails = passwordForm.querySelector("details");
  expect(passwordDetails).not.toHaveAttribute("open");
  fireEvent.click(passwordDetails.querySelector("summary"));
  expect(passwordDetails).toHaveAttribute("open");
  await userEvent.type(
    within(passwordForm).getByLabelText("Current password"),
    "password789",
  );
  await userEvent.type(
    within(passwordForm).getByLabelText("New password"),
    "passwordABC",
  );
  await userEvent.type(
    within(passwordForm).getByLabelText("Confirm new password"),
    "differentABC",
  );
  fireEvent.submit(passwordForm);
  expect(screen.getByText("New passwords do not match.")).toBeInTheDocument();
  expect(changePassword).not.toHaveBeenCalled();

  fireEvent.change(
    within(passwordForm).getByLabelText("Confirm new password"),
    {
      target: { value: "passwordABC" },
    },
  );
  changePassword.mockRejectedValueOnce(new Error("No password change"));
  fireEvent.submit(passwordForm);
  expect(await screen.findByText("No password change")).toBeInTheDocument();
  changePassword.mockRejectedValueOnce(new Error());
  fireEvent.submit(passwordForm);
  expect(
    await screen.findByText("Unable to change your password."),
  ).toBeInTheDocument();
  changePassword.mockResolvedValueOnce({ message: "changed" });
  fireEvent.submit(passwordForm);
  await waitFor(() =>
    expect(changePassword).toHaveBeenLastCalledWith({
      currentPassword: "password789",
      newPassword: "passwordABC",
      newPasswordConfirm: "passwordABC",
    }),
  );
}

export async function checkDeletion(deleteAccount) {
  const deleteForm = screen
    .getByRole("heading", { name: "Delete account" })
    .closest("form");
  const deleteDetails = deleteForm.querySelector("details");
  expect(deleteDetails).not.toHaveAttribute("open");
  fireEvent.click(deleteDetails.querySelector("summary"));
  expect(deleteDetails).toHaveAttribute("open");
  // Deleting starts by emailing a confirmation code.
  const requestCodeButton = within(deleteForm).getByRole("button", {
    name: "Email a confirmation code",
  });
  expect(requestCodeButton).toBeDisabled();
  await userEvent.type(
    within(deleteForm).getByLabelText("Type DELETE to confirm"),
    "DELETE",
  );
  expect(requestCodeButton).not.toBeDisabled();

  requestAccountDeletionCode.mockRejectedValueOnce(new Error("No code"));
  fireEvent.submit(deleteForm);
  expect(await screen.findByText("No code")).toBeInTheDocument();

  requestAccountDeletionCode.mockResolvedValueOnce({ message: "sent" });
  fireEvent.submit(deleteForm);
  expect(
    await screen.findByText(
      "We emailed a confirmation code. Enter it to delete your account.",
    ),
  ).toBeInTheDocument();

  const deleteButton = within(deleteForm).getByRole("button", {
    name: "Delete account permanently",
  });
  expect(deleteButton).toBeDisabled();
  await userEvent.type(
    within(deleteForm).getByLabelText("Confirmation code"),
    "654321",
  );
  expect(deleteButton).not.toBeDisabled();

  deleteAccount.mockRejectedValueOnce(new Error("No deletion"));
  fireEvent.submit(deleteForm);
  expect(await screen.findByText("No deletion")).toBeInTheDocument();
  deleteAccount.mockRejectedValueOnce(new Error());
  fireEvent.submit(deleteForm);
  expect(
    await screen.findByText("Unable to delete your account."),
  ).toBeInTheDocument();
  deleteAccount.mockResolvedValueOnce({ message: "deleted" });
  fireEvent.submit(deleteForm);
  await waitFor(() =>
    expect(deleteAccount).toHaveBeenLastCalledWith({ code: "654321" }),
  );
}
