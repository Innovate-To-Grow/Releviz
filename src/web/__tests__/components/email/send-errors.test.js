/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import EmailSendDialog from "@/components/email/EmailSendDialog";
import {
  restoreSendFixtures,
  renderDialog,
  button,
  EMAIL,
} from "@/__tests__/components/email/send-fixtures";

describe("EmailSendDialog", () => {
  afterEach(restoreSendFixtures);

  test("a preview error shows at the top of the Review step", () => {
    renderDialog({
      error: "Could not prepare the preview.",
      recipientsSummary: <p>Summary line</p>,
    });
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Could not prepare the preview.");
    // The error comes before the summary.
    expect(
      alert.compareDocumentPosition(screen.getByText("Summary line")) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  test("an error from sending stays on the Confirm step with a way back", async () => {
    const user = userEvent.setup();
    const { rerender, onConfirm, onClose } = renderDialog();
    await user.click(button("Continue"));
    await user.click(button("Send 3 emails"));
    rerender(
      <div>
        <button type="button">Opener</button>
        <EmailSendDialog
          title="Send invitations"
          recipientCount={3}
          email={EMAIL}
          error="Too many invitation requests. Try again in a minute."
          onConfirm={onConfirm}
          onClose={onClose}
        />
      </div>,
    );
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Too many invitation requests. Try again in a minute.",
    );
    expect(
      screen.getByRole("heading", { name: "Send 3 emails now?" }),
    ).toBeInTheDocument();
    expect(button("Back")).toBeEnabled();
    expect(button("Send 3 emails")).toBeEnabled();
  });

  test("a rejected send shows its message on the Confirm step until the organizer goes back", async () => {
    const user = userEvent.setup();
    const onConfirm = jest
      .fn()
      .mockRejectedValueOnce(new Error("The event is closed."))
      .mockRejectedValueOnce({})
      .mockResolvedValueOnce(undefined);
    renderDialog({ onConfirm });

    await user.click(button("Continue"));
    await user.click(button("Send 3 emails"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The event is closed.",
    );
    expect(
      screen.getByRole("heading", { name: "Send 3 emails now?" }),
    ).toBeInTheDocument();

    await user.click(button("Back"));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    await user.click(button("Continue"));
    await user.click(button("Send 3 emails"));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The emails could not be sent. Try again.",
    );

    await user.click(button("Send 3 emails"));
    await act(async () => {});
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(onConfirm).toHaveBeenCalledTimes(3);
  });

  test("works without an onConfirm handler", async () => {
    const user = userEvent.setup();
    render(
      <EmailSendDialog
        title="Send invitations"
        recipientCount={1}
        email={EMAIL}
        onClose={jest.fn()}
      />,
    );
    await user.click(button("Continue"));
    await user.click(button("Send 1 email"));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
