/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  renderPanel,
  person,
  field,
  save,
} from "@/__tests__/components/participants/person/person-details";

describe("PersonPanel", () => {
  test("a locked email explains why and the organizer's own row is read-only", () => {
    const { unmount } = renderPanel(
      person({ canOrganizerEditEmail: false, invitationStatus: "accepted" }),
    );
    expect(field("Email")).toBeDisabled();
    expect(field("Email")).toHaveAccessibleDescription(
      "Ada Lovelace already signed in, so this address can't change. Remove Ada Lovelace and add them again if it is wrong.",
    );
    expect(screen.getByText("Accepted")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Resend" })).toBeEnabled();
    unmount();

    renderPanel(person({ isOrganizer: true, canOrganizerEditEmail: false }));
    expect(
      screen.getByRole("dialog", { name: "Ada Lovelace (you)" }),
    ).toHaveTextContent("Your own row.");
    expect(field("Full name")).toBeDisabled();
    expect(field("Full name")).toHaveAccessibleDescription(
      "From your account settings",
    );
    expect(field("Email")).toHaveAccessibleDescription(
      "From your account settings",
    );
    expect(
      screen.getByRole("button", { name: "Edit my schedule" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Invitation" })).toBeNull();
  });

  test("a person with no email of their own can be given one", async () => {
    const user = userEvent.setup();
    const handlers = renderPanel(
      person({
        organizerManaged: true,
        email: "org@example.com",
        accountAccess: "full",
      }),
    );
    expect(screen.getByRole("dialog")).toHaveTextContent(
      "No email of their own. You enter their schedule.",
    );
    expect(field("Email")).toHaveValue("");
    expect(field("Email")).toHaveAttribute(
      "placeholder",
      "Add their email to invite them",
    );
    expect(screen.queryByRole("heading", { name: "Invitation" })).toBeNull();
    await user.type(field("Email"), "Ada@Example.com");
    await user.click(save());
    await waitFor(() =>
      expect(handlers.onSave).toHaveBeenCalledWith({
        email: "ada@example.com",
      }),
    );
  });

  test("a person who answers themselves keeps their name and has no schedule button", () => {
    renderPanel(
      person({
        accountAccess: "full",
        canOrganizerEditAvailability: false,
        canOrganizerEditEmail: false,
        invitationStatus: "sent",
        invitationSentAt: "2026-09-10T10:00:00Z",
      }),
    );
    expect(screen.getByRole("dialog")).toHaveTextContent(
      "Answers with their own account.",
    );
    expect(screen.getByText("Answers themselves")).toHaveAttribute(
      "title",
      "Ada Lovelace answered with their own account, so only they can change it.",
    );
    expect(field("Full name")).toBeDisabled();
    expect(field("Full name")).toHaveAccessibleDescription(
      "They set their own name in their Releviz account.",
    );
    expect(
      screen.getByText(
        `Sent on ${new Date("2026-09-10T10:00:00Z").toLocaleString([], {})}`,
      ),
    ).toBeInTheDocument();
  });

  test("shows a full account that can still be entered for, plus delivery states", () => {
    const { unmount } = renderPanel(
      person({ accountAccess: "full", invitationStatus: "sent" }),
    );
    expect(screen.getByRole("dialog")).toHaveTextContent(
      "Has a Releviz account. You can enter their schedule until they answer themselves.",
    );
    expect(screen.getByText("Sent")).toBeInTheDocument();
    unmount();
    renderPanel(
      person({ invitationStatus: "sent", invitationDelivery: "queued" }),
    );
    expect(screen.getByText("Sending…")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Resend" })).toBeDisabled();
  });
});
