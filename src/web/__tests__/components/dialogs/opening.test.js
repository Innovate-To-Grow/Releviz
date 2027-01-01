/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { fireEvent, render, screen } from "@testing-library/react";
import {
  restoreModalFixtures,
  Harness,
} from "@/__tests__/components/dialogs/modal-fixtures";

describe("Modal", () => {
  afterEach(restoreModalFixtures);

  test("renders nothing while closed", () => {
    const { container } = render(<Harness open={false}>Hidden</Harness>);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(container).toHaveTextContent("Opener");
    expect(document.body.style.overflow).toBe("");
  });

  test("labels the dialog, locks scrolling, and restores focus on close", () => {
    const opener = () => screen.getByRole("button", { name: "Opener" });
    const { rerender } = render(<Harness open={false}>Body</Harness>);
    opener().focus();
    rerender(
      <Harness
        eyebrow="Danger zone"
        description="This cannot be undone."
        footer={<button type="button">Confirm</button>}
      >
        <input aria-label="Reason" />
      </Harness>,
    );
    const dialog = screen.getByRole("dialog", { name: "Delete event" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog).toHaveAccessibleDescription("This cannot be undone.");
    expect(screen.getByText("Danger zone")).toHaveClass("app-modal__eyebrow");
    expect(screen.getByRole("button", { name: "Confirm" })).toBeInTheDocument();
    expect(dialog).toHaveClass("app-modal--md");
    expect(document.body.style.overflow).toBe("hidden");
    // The first focusable control receives focus when nothing is marked.
    expect(screen.getByRole("button", { name: "Close dialog" })).toHaveFocus();
    rerender(<Harness open={false}>Body</Harness>);
    expect(document.body.style.overflow).toBe("");
    expect(opener()).toHaveFocus();
  });

  test("prefers a data-autofocus control and falls back to the dialog itself", () => {
    const { unmount } = render(
      <Harness>
        <button type="button">First</button>
        <button type="button" data-autofocus="">
          Preferred
        </button>
      </Harness>,
    );
    expect(screen.getByRole("button", { name: "Preferred" })).toHaveFocus();
    unmount();
    render(
      <Harness dismissible={false}>
        <p>Read-only notice</p>
      </Harness>,
    );
    expect(screen.getByRole("dialog")).toHaveFocus();
    expect(
      screen.queryByRole("button", { name: "Close dialog" }),
    ).not.toBeInTheDocument();
  });

  test("closes on Escape, the close button, and backdrop clicks unless busy or non-dismissible", () => {
    const onClose = jest.fn();
    const { rerender } = render(
      <Harness onClose={onClose}>
        <button type="button">Inside</button>
      </Harness>,
    );
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole("button", { name: "Close dialog" }));
    expect(onClose).toHaveBeenCalledTimes(2);
    const backdrop = document.querySelector(".app-modal-backdrop");
    fireEvent.mouseDown(backdrop);
    expect(onClose).toHaveBeenCalledTimes(3);
    // Presses that start inside the dialog never dismiss it.
    fireEvent.mouseDown(screen.getByRole("button", { name: "Inside" }));
    expect(onClose).toHaveBeenCalledTimes(3);

    rerender(
      <Harness onClose={onClose} busy>
        <button type="button">Inside</button>
      </Harness>,
    );
    fireEvent.keyDown(document, { key: "Escape" });
    fireEvent.mouseDown(document.querySelector(".app-modal-backdrop"));
    expect(onClose).toHaveBeenCalledTimes(3);
    expect(screen.getByRole("button", { name: "Close dialog" })).toBeDisabled();

    rerender(
      <Harness onClose={onClose} dismissible={false}>
        <button type="button">Inside</button>
      </Harness>,
    );
    fireEvent.keyDown(document, { key: "Escape" });
    fireEvent.mouseDown(document.querySelector(".app-modal-backdrop"));
    expect(onClose).toHaveBeenCalledTimes(3);
  });
});
