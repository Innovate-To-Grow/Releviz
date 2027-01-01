import { render, screen, within } from "@testing-library/react";
import MeetingCalendar from "@/components/schedule/MeetingCalendar";
import {
  weeklyEvent,
  results,
  NOW,
} from "@/__tests__/components/calendar/support/calendar-events";

export const cell = (index) =>
  document.querySelector(`[data-cell-idx="${index}"]`);

export function columnHeaders() {
  return within(screen.getByRole("grid"))
    .getAllByRole("columnheader")
    .slice(1)
    .map((header) => header.getAttribute("title"));
}

export function tabbableCells() {
  return [...document.querySelectorAll('[role="gridcell"][tabindex="0"]')];
}

export function renderCalendar(props = {}) {
  const onSelect = jest.fn();
  const onChannelChange = jest.fn();
  const utils = render(
    <MeetingCalendar
      event={weeklyEvent}
      results={results}
      channel="inperson"
      onSelect={onSelect}
      onChannelChange={onChannelChange}
      now={NOW}
      {...props}
    />,
  );
  return { ...utils, onSelect, onChannelChange };
}

export const resetCalendar = () => {
  jest.resetAllMocks();
  window.matchMedia = jest.fn().mockReturnValue({ matches: false });
  HTMLElement.prototype.scrollIntoView = jest.fn();
  HTMLElement.prototype.scrollTo = jest.fn();
  global.IntersectionObserver = class IntersectionObserver {
    constructor(callback) {
      this.callback = callback;
    }

    observe(target) {
      this.callback([{ isIntersecting: true, target }]);
    }

    unobserve() {}

    disconnect() {}
  };
};
