import { resultsAreCurrent } from "@/__tests__/components/results/support/freshness";
import { act, screen } from "@testing-library/react";
import {
  LIVE_REFRESH_BACKSTOP_PACE,
  LIVE_REFRESH_FASTEST_MS,
} from "@/lib/live/liveRefresh";
import {
  fetchEvent,
  fetchEventActivity,
  fetchEventResults,
} from "@/lib/api/events";
import { fetchRoster } from "@/lib/api/roster";
import { event } from "@/__tests__/components/organizer/support/event";
import { renderView } from "@/__tests__/components/organizer/support/workspace";
import { streams } from "@/__tests__/components/organizer/support/server";

// The pace eases off after each quiet pass, from the fastest (3 s)
// through these waits to the slowest (15 s), and snaps back on activity.

export const FASTEST = LIVE_REFRESH_FASTEST_MS;

export const EASED = [4500, 6750, 10125, 15000];

export const resetLive = () => {
  jest.useFakeTimers();
};

export const restoreLive = () => {
  delete document.visibilityState;
  jest.useRealTimers();
};

export async function renderLiveWorkspace(
  setEvent = jest.fn(),
  currentEvent = event,
) {
  const view = renderView(setEvent, currentEvent);
  await screen.findByText("Ada Faculty");
  await resultsAreCurrent(3);
  fetchEvent.mockClear();
  fetchRoster.mockClear();
  fetchEventResults.mockClear();
  fetchEventActivity.mockClear();
  return view;
}

export async function tick(ms = FASTEST) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
}

export function setTabVisibility(state) {
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    get: () => state,
  });
}

// While the server pushes, the poll only checks once a minute.

export const BACKSTOP = LIVE_REFRESH_BACKSTOP_PACE.fastestMs;

// Pushes one of the server's frames into the newest stream, inside act
// so the workspace's reaction to it settles.

export async function pushFrame(name, ...args) {
  await act(async () => {
    streams.at(-1).handlers[name](...args);
  });
}
