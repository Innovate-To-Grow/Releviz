import { act, fireEvent, screen, within } from "@testing-library/react";

export async function checkProfile(updateProfile) {
  const settingsNav = screen.getByRole("navigation", {
    name: "Settings sections",
  });
  expect(
    within(settingsNav).getByRole("link", { name: "Profile" }),
  ).toHaveAttribute("href", "#profile");
  expect(
    within(settingsNav).getByRole("link", { name: "Active sessions" }),
  ).toHaveAttribute("href", "#sessions");
  expect(
    within(settingsNav).getByRole("link", { name: "Password" }),
  ).toHaveAttribute("href", "#password");
  expect(
    within(settingsNav).getByRole("link", { name: "Danger zone" }),
  ).toHaveAttribute("href", "#danger-zone");
  expect(screen.getByText("Loading active sessions...")).toBeInTheDocument();
  expect(await screen.findByText("This device")).toBeInTheDocument();
  expect(screen.getByText("Other device")).toBeInTheDocument();
  expect(screen.getByText("Unknown browser")).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText("First name"), {
    target: { value: "Augusta" },
  });
  fireEvent.change(screen.getByLabelText("Last name"), {
    target: { value: "King" },
  });
  expect(screen.queryByLabelText("Organization")).not.toBeInTheDocument();
  expect(screen.queryByLabelText("Title")).not.toBeInTheDocument();
  let savedTimeout;
  const timeoutSpy = jest
    .spyOn(window, "setTimeout")
    .mockImplementation((callback) => {
      savedTimeout = callback;
      return 1;
    });
  fireEvent.click(screen.getByText("Save profile"));
  await act(async () => {});
  expect(updateProfile).toHaveBeenCalledWith({
    first_name: "Augusta",
    last_name: "King",
  });
  expect(screen.getByText("Saved")).toBeInTheDocument();
  expect(timeoutSpy).toHaveBeenCalledWith(expect.any(Function), 2000);
  act(() => savedTimeout());
  expect(screen.queryByText("Saved")).not.toBeInTheDocument();
  timeoutSpy.mockRestore();

  updateProfile.mockRejectedValueOnce(new Error("No save"));
  fireEvent.click(screen.getByText("Save profile"));
  expect(await screen.findByText("No save")).toBeInTheDocument();

  updateProfile.mockRejectedValueOnce(new Error());
  fireEvent.click(screen.getByText("Save profile"));
  expect(
    await screen.findByText("Unable to save profile."),
  ).toBeInTheDocument();
}
