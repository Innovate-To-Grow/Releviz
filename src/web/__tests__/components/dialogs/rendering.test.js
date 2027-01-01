/**
 * @jest-environment jsdom
 */

import "@testing-library/jest-dom";

import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import Modal from "@/components/ui/Modal";
import {
  restoreModalFixtures,
  Harness,
} from "@/__tests__/components/dialogs/modal-fixtures";

describe("Modal", () => {
  afterEach(restoreModalFixtures);

  test("renders as a form with a custom label and size", async () => {
    const onSubmit = jest.fn((event) => event.preventDefault());
    render(
      <div>
        <Modal
          as="form"
          size="lg"
          labelledBy="custom-title"
          title="Rename"
          onClose={() => {}}
          onSubmit={onSubmit}
          className="extra"
          footer={<button type="submit">Save</button>}
        >
          <input aria-label="Name" />
        </Modal>
      </div>,
    );
    const dialog = screen.getByRole("dialog", { name: "Rename" });
    // The title takes the given id, for a page that points at it.
    expect(dialog).toHaveAttribute("aria-labelledby", "custom-title");
    expect(document.getElementById("custom-title")).toBe(
      screen.getByRole("heading", { level: 2, name: "Rename" }),
    );
    expect(dialog.tagName).toBe("FORM");
    expect(dialog).toHaveClass("app-modal--lg", "extra");
    expect(dialog).not.toHaveAttribute("aria-describedby");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  test("renders on the page body, clear of a sticky parent's stacking context", () => {
    // A sticky or pinned ancestor (the pinned Time Table calendar, the
    // Participants selection bar) is its own stacking context: a dialog drawn
    // inside it sits under the sticky section nav however high its z-index,
    // so the dialog is drawn on the body instead.
    const onClose = jest.fn();
    const { container } = render(
      <div style={{ position: "sticky" }}>
        <Modal title="Finalize meeting" onClose={onClose}>
          <button type="button">Inside</button>
        </Modal>
      </div>,
    );
    const dialog = screen.getByRole("dialog", { name: "Finalize meeting" });
    const backdrop = dialog.parentElement;
    expect(backdrop).toHaveClass("app-modal-backdrop");
    expect(backdrop.parentElement).toBe(document.body);
    expect(container).not.toContainElement(dialog);
    // Focus and dismissal work as before.
    expect(screen.getByRole("button", { name: "Close dialog" })).toHaveFocus();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  test("server markup keeps the dialog in place until it is hydrated onto the body", async () => {
    const onClose = jest.fn();
    const tree = (
      <Harness onClose={onClose}>
        <button type="button">Inside</button>
      </Harness>
    );
    const html = renderToString(tree);
    expect(html).toContain('role="dialog"');
    const container = document.createElement("div");
    container.innerHTML = html;
    document.body.appendChild(container);
    expect(container.querySelector('[role="dialog"]')).not.toBeNull();

    let root;
    await act(async () => {
      root = hydrateRoot(container, tree);
    });
    const dialog = screen.getByRole("dialog", { name: "Delete event" });
    expect(dialog.parentElement.parentElement).toBe(document.body);
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    // The dialog that moved is the one that has focus and hears Escape.
    expect(screen.getByRole("button", { name: "Close dialog" })).toHaveFocus();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
    await act(async () => root.unmount());
    container.remove();
  });
});
