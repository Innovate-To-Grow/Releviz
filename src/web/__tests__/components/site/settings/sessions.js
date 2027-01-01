import { fireEvent, screen, waitFor } from "@testing-library/react";
import { navigateTo } from "@/lib/shared/navigation";

export async function checkSessions(revokeSession, logoutAll) {
  revokeSession.mockRejectedValueOnce(new Error("No revoke"));
  fireEvent.click(screen.getByRole("button", { name: "Revoke" }));
  expect(await screen.findByText("No revoke")).toBeInTheDocument();
  revokeSession.mockRejectedValueOnce(new Error());
  fireEvent.click(screen.getByRole("button", { name: "Revoke" }));
  expect(
    await screen.findByText("Unable to revoke this session."),
  ).toBeInTheDocument();
  revokeSession.mockResolvedValueOnce({ currentRevoked: false });
  fireEvent.click(screen.getByRole("button", { name: "Revoke" }));
  await waitFor(() =>
    expect(screen.queryByText("Other device")).not.toBeInTheDocument(),
  );

  revokeSession.mockResolvedValueOnce({ currentRevoked: true });
  fireEvent.click(screen.getByRole("button", { name: "Sign out this device" }));
  await waitFor(() =>
    expect(navigateTo).toHaveBeenCalledWith("/login?next=/settings"),
  );
  await waitFor(() =>
    expect(
      screen.getByRole("button", { name: "Sign out all devices" }),
    ).not.toBeDisabled(),
  );

  logoutAll.mockRejectedValueOnce(new Error("No all"));
  fireEvent.click(screen.getByRole("button", { name: "Sign out all devices" }));
  expect(await screen.findByText("No all")).toBeInTheDocument();
  logoutAll.mockRejectedValueOnce(new Error());
  fireEvent.click(screen.getByRole("button", { name: "Sign out all devices" }));
  expect(
    await screen.findByText("Unable to sign out all devices."),
  ).toBeInTheDocument();
  logoutAll.mockResolvedValueOnce();
  fireEvent.click(screen.getByRole("button", { name: "Sign out all devices" }));
  await waitFor(() => expect(logoutAll).toHaveBeenCalledTimes(3));
}
