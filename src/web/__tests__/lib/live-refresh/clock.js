import { createLiveRefreshScheduler } from "@/lib/live/liveRefresh";

export const tab = { visible: undefined };

export const resetClock = () => {
  jest.useFakeTimers();
  tab.visible = true;
};

export const restoreClock = () => {
  jest.useRealTimers();
};

export function start(outcome = "quiet", options = {}) {
  const check = jest.fn(async () =>
    typeof outcome === "function" ? outcome() : outcome,
  );
  const scheduler = createLiveRefreshScheduler({
    check,
    isVisible: () => tab.visible,
    ...options,
  });
  scheduler.start();
  return { check, scheduler };
}

export async function tick(ms) {
  await jest.advanceTimersByTimeAsync(ms);
}
