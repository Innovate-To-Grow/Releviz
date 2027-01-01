/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/roster/support/roster-mocks";

import "@testing-library/jest-dom";

import { fireEvent, screen, within } from "@testing-library/react";
import {
  resetPanel,
  renderPanel,
  openEditor,
} from "@/__tests__/components/roster/support/panel";

beforeEach(resetPanel);

describe("RosterPanel schedule drawer", () => {
  test("confirms before discarding unsaved edits and restores focus on close", async () => {
    await renderPanel();
    const trigger = (
      await screen.findAllByRole("button", { name: "Edit schedule" })
    )[0];
    trigger.focus();
    let dialog = await openEditor();
    expect(
      within(dialog).getByRole("button", { name: "Close schedule editor" }),
    ).toHaveFocus();
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();

    dialog = await openEditor();
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Paint in-person" }),
    );
    fireEvent.keyDown(document, { key: "Escape" });
    let discardDialog = await screen.findByRole("dialog", {
      name: "Discard unsaved changes?",
    });
    expect(
      screen.getByRole("dialog", { name: "Edit Temp Person's schedule" }),
    ).toBeInTheDocument();

    // Escape while the dialog is open closes only the dialog.
    fireEvent.keyDown(document, { key: "Escape" });
    expect(
      screen.queryByRole("dialog", { name: "Discard unsaved changes?" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("dialog", { name: "Edit Temp Person's schedule" }),
    ).toBeInTheDocument();

    fireEvent.keyDown(document, { key: "Escape" });
    discardDialog = await screen.findByRole("dialog", {
      name: "Discard unsaved changes?",
    });
    fireEvent.click(
      within(discardDialog).getByRole("button", { name: "Cancel" }),
    );
    fireEvent.keyDown(document, { key: "Escape" });
    discardDialog = await screen.findByRole("dialog", {
      name: "Discard unsaved changes?",
    });
    fireEvent.click(
      within(discardDialog).getByRole("button", { name: "Discard changes" }),
    );
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    expect(document.body.style.overflow).toBe("");
  });
});
