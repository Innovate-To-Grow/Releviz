/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/events/support/management-mocks";

import "@testing-library/jest-dom";

import { screen } from "@testing-library/react";
import {
  resetOrganizer,
  baseEvent,
} from "@/__tests__/components/events/support/organizer";
import { render } from "@testing-library/react";
import CreateEvent from "@/components/event/CreateEvent";
beforeEach(resetOrganizer);

describe("organizer event management UI", () => {
  test("a request for the deadline focuses the field, which is not behind Advanced options", () => {
    const quiet = render(
      <CreateEvent
        operation="edit"
        presentation="inline"
        initialEvent={baseEvent}
      />,
    );
    // The deadline is one of the main settings, so it is on screen without a
    // request while the rarely used ones stay folded.
    const advanced = screen.getByText("Advanced options").closest("details");
    expect(advanced).not.toHaveAttribute("open");
    expect(advanced).not.toContainElement(
      screen.getByLabelText("Response Deadline"),
    );
    expect(screen.getByLabelText("Response Deadline")).toBeVisible();
    expect(screen.getByLabelText("Response Deadline")).not.toHaveFocus();
    quiet.unmount();

    const view = render(
      <CreateEvent
        operation="edit"
        presentation="inline"
        initialEvent={baseEvent}
        focusRequest={{ field: "deadline" }}
      />,
    );
    const folded = screen.getByText("Advanced options").closest("details");
    expect(folded).not.toHaveAttribute("open");
    expect(screen.getByLabelText("Response Deadline")).toHaveFocus();
    // Optional, what it does, and whose clock the picker shows.
    expect(
      screen.getByLabelText("Response Deadline"),
    ).toHaveAccessibleDescription(
      "Optional. People can't respond after this time; without one, responses stay open until you close them. Uses the event timezone (UTC).",
    );

    // A fresh request moves the keyboard there again.
    screen.getByLabelText("Response Deadline").blur();
    view.rerender(
      <CreateEvent
        operation="edit"
        presentation="inline"
        initialEvent={baseEvent}
        focusRequest={{ field: "deadline" }}
      />,
    );
    expect(screen.getByLabelText("Response Deadline")).toHaveFocus();

    // A request for anything else leaves the keyboard where it is.
    screen.getByLabelText("Response Deadline").blur();
    view.rerender(
      <CreateEvent
        operation="edit"
        presentation="inline"
        initialEvent={baseEvent}
        focusRequest={{ field: "name" }}
      />,
    );
    expect(screen.getByLabelText("Response Deadline")).not.toHaveFocus();
    expect(folded).not.toHaveAttribute("open");
  });
});
