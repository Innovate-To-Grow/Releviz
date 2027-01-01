/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import EmailSendDialog from "@/components/email/EmailSendDialog";
import {
  restoreSendFixtures,
  renderDialog,
  dialog,
  button,
  queryButton,
  EMAIL,
} from "@/__tests__/components/email/send-fixtures";

describe("EmailSendDialog", () => {
  afterEach(restoreSendFixtures);

  test("opens on the Review step with the summary, the preview and a safe initial focus", async () => {
    const user = userEvent.setup();
    const { onClose } = renderDialog({
      recipientsSummary: <p>3 will get an invitation now</p>,
      emailNote:
        "Shown for Ada Lovelace. Each person gets their own private link.",
      children: <p>Extra review content</p>,
    });

    expect(dialog()).toHaveAttribute("aria-modal", "true");
    expect(dialog()).toHaveAccessibleDescription(
      "Check what people will receive before anything is sent.",
    );
    expect(screen.getByText("Step 1 of 2: Review")).toBeInTheDocument();
    expect(
      screen.getByText("3 will get an invitation now"),
    ).toBeInTheDocument();
    expect(screen.getByText("Extra review content")).toBeInTheDocument();
    expect(
      screen.getByText(
        "Shown for Ada Lovelace. Each person gets their own private link.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByTitle("Email preview")).toHaveAttribute("sandbox", "");
    expect(
      within(dialog()).getByRole("tab", { name: "Plain text" }),
    ).toBeInTheDocument();
    // Cancel is the safe place to start.
    expect(button("Cancel")).toHaveFocus();
    expect(button("Continue")).toBeEnabled();
    expect(queryButton("Back")).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    await user.click(button("Cancel"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test("shows a loading state and keeps Continue disabled until the preview arrives", () => {
    const summary = <p>Counting people</p>;
    const { rerender, onConfirm, onClose } = renderDialog({
      loading: true,
      email: null,
      recipientsSummary: summary,
    });
    expect(screen.getByRole("status")).toHaveTextContent(
      "Preparing the email preview…",
    );
    // The summary stays so its controls keep their state while re-previewing.
    expect(screen.getByText("Counting people")).toBeInTheDocument();
    expect(button("Continue")).toBeDisabled();
    expect(screen.queryByTitle("Email preview")).not.toBeInTheDocument();
    fireEvent.click(button("Continue"));
    expect(screen.getByText("Step 1 of 2: Review")).toBeInTheDocument();

    rerender(
      <EmailSendDialog
        title="Send invitations"
        recipientCount={3}
        email={EMAIL}
        recipientsSummary={summary}
        onConfirm={onConfirm}
        onClose={onClose}
      />,
    );
    expect(
      screen.queryByText("Preparing the email preview…"),
    ).not.toBeInTheDocument();
    expect(screen.getByTitle("Email preview")).toBeInTheDocument();
    expect(button("Continue")).toBeEnabled();
  });

  test("with nobody to email it explains why and does not continue", () => {
    const { rerender, onConfirm, onClose } = renderDialog({
      recipientCount: 0,
      email: null,
    });
    const status = screen.getByRole("status");
    expect(status).toHaveClass("alert-info");
    expect(status).toHaveTextContent("Nobody will receive this email.");
    expect(button("Continue")).toBeDisabled();
    expect(screen.queryByTitle("Email preview")).not.toBeInTheDocument();

    rerender(
      <EmailSendDialog
        title="Send invitations"
        recipientCount={0}
        email={null}
        emptyMessage="Nobody in this selection can be invited."
        onConfirm={onConfirm}
        onClose={onClose}
      />,
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "Nobody in this selection can be invited.",
    );
    expect(button("Continue")).toBeDisabled();
  });

  test("without a count or an email it treats the send as reaching nobody", () => {
    render(<EmailSendDialog title="Send reminders" onClose={jest.fn()} />);
    expect(
      screen.getByRole("dialog", { name: "Send reminders" }),
    ).toHaveTextContent("Nobody will receive this email.");
    expect(button("Continue")).toBeDisabled();
  });

  test("allowEmpty lets the organizer continue when nobody will be emailed", async () => {
    const user = userEvent.setup();
    const { onConfirm } = renderDialog({
      title: "Finalize meeting",
      recipientCount: 0,
      email: null,
      allowEmpty: true,
      emptyMessage:
        "Nobody has been invited by email, so no confirmation emails will be sent.",
      confirmTitle: "Finalize without emailing anyone?",
      sendLabel: "Finalize meeting",
    });
    expect(screen.getByRole("status")).toHaveTextContent(
      "Nobody has been invited by email, so no confirmation emails will be sent.",
    );
    await user.click(button("Continue"));
    expect(
      screen.getByRole("heading", {
        name: "Finalize without emailing anyone?",
      }),
    ).toHaveFocus();
    expect(screen.getByText("No emails will be sent.")).toBeInTheDocument();
    await user.click(button("Finalize meeting"));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});
