import { act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

// The delivery card paces its own reads with fake timers; user events must
// advance them too, or they never settle.

export function withFakeTimers(run) {
  return async () => {
    jest.useFakeTimers();
    try {
      await run(userEvent.setup({ advanceTimers: jest.advanceTimersByTime }));
    } finally {
      delete document.visibilityState;
      jest.useRealTimers();
    }
  };
}

export async function tick(ms) {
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
