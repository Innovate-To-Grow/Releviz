/**
 * @jest-environment jsdom
 */

import "@/__tests__/components/roster/support/roster-mocks";

import "@testing-library/jest-dom";

import { fireEvent } from "@testing-library/react";
import { act, render, screen } from "@testing-library/react";
import RosterPanel from "@/components/schedule/RosterPanel";
import { resetPanel } from "@/__tests__/components/roster/support/panel";
import { event } from "@/__tests__/components/roster/support/people";

beforeEach(resetPanel);

describe("RosterPanel states", () => {
  test("locks the list once the response deadline has passed, noticed on its own", async () => {
    jest.useFakeTimers();
    try {
      const deadline = new Date(Date.now() + 30000).toISOString();
      const onEditDeadline = jest.fn();
      render(
        <RosterPanel
          event={{ ...event, responseDeadline: deadline }}
          setEvent={jest.fn()}
          getToken={jest.fn().mockResolvedValue("token")}
          onEditDeadline={onEditDeadline}
        />,
      );
      await act(async () => {
        jest.advanceTimersByTime(0);
      });
      expect(await screen.findByText(/^Temp Person/)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Email" })).toBeEnabled();
      expect(screen.queryByText(/has passed/)).not.toBeInTheDocument();

      await act(async () => {
        jest.advanceTimersByTime(61000);
      });
      expect(screen.getByRole("status", { name: "" })).toBeInTheDocument();
      expect(
        screen.getByText(/The response deadline .* has passed/),
      ).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Change deadline" }));
      expect(onEditDeadline).toHaveBeenCalledTimes(1);
      expect(
        screen.queryByRole("button", { name: "Email" }),
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "+ Add person" }),
      ).toHaveAttribute(
        "title",
        "The response deadline has passed, so people can't be added, invited or changed.",
      );
      // Schedules can still be entered for people the organizer answers for.
      expect(
        screen.getAllByRole("button", { name: "Edit schedule" })[0],
      ).toBeEnabled();
      expect(screen.getByLabelText("Select Temp Person")).toBeDisabled();
    } finally {
      jest.useRealTimers();
    }
  });
});
