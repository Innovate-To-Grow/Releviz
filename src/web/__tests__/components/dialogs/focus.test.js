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

  test("traps Tab and Shift+Tab inside the dialog", () => {
    render(
      <Harness footer={<button type="button">Last</button>}>
        <input aria-label="Reason" />
      </Harness>,
    );
    const first = screen.getByRole("button", { name: "Close dialog" });
    const last = screen.getByRole("button", { name: "Last" });
    expect(first).toHaveFocus();
    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    expect(last).toHaveFocus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(first).toHaveFocus();
    // Tabbing from the middle is left to the browser.
    screen.getByLabelText("Reason").focus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(screen.getByLabelText("Reason")).toHaveFocus();
    // Other keys are ignored.
    fireEvent.keyDown(document, { key: "ArrowDown" });
    expect(screen.getByLabelText("Reason")).toHaveFocus();
  });

  test("keeps focus on the dialog when nothing inside can take it", () => {
    render(
      <Harness dismissible={false}>
        <p>Nothing focusable</p>
      </Harness>,
    );
    const dialog = screen.getByRole("dialog");
    document.body.focus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(dialog).toHaveFocus();
  });
});
