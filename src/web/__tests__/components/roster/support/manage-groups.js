import { fireEvent, screen } from "@testing-library/react";

export async function openGroups() {
  fireEvent.click(await screen.findByRole("button", { name: /^Group: / }));
  fireEvent.click(screen.getByRole("button", { name: "Manage groups…" }));
  return screen.findByRole("dialog", { name: "Groups" });
}
