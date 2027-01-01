/**
 * @jest-environment jsdom
 */

import {
  LIVE_REFRESH_ACTIVE_PACE,
  LIVE_REFRESH_BACKSTOP_PACE,
  LIVE_REFRESH_FASTEST_MS,
  LIVE_REFRESH_IDLE_PACE,
  LIVE_REFRESH_SLOWEST_MS,
  nextLiveRefreshDelay,
} from "@/lib/live/liveRefresh";

describe("live refresh pace", () => {
  test("eases off while quiet, settles at the slowest, and snaps back on a change", () => {
    expect(LIVE_REFRESH_FASTEST_MS).toBe(3000);
    expect(LIVE_REFRESH_SLOWEST_MS).toBe(15000);

    const waits = [LIVE_REFRESH_FASTEST_MS];
    while (waits.at(-1) < LIVE_REFRESH_SLOWEST_MS) {
      waits.push(nextLiveRefreshDelay(waits.at(-1), "quiet"));
    }
    expect(waits).toEqual([3000, 4500, 6750, 10125, 15000]);
    expect(nextLiveRefreshDelay(15000, "quiet")).toBe(15000);

    // A failed check eases off the same way; a skipped one learns nothing.
    expect(nextLiveRefreshDelay(3000, "failed")).toBe(4500);
    expect(nextLiveRefreshDelay(15000, "failed")).toBe(15000);
    expect(nextLiveRefreshDelay(10125, "skipped")).toBe(10125);

    expect(nextLiveRefreshDelay(10125, "changed")).toBe(3000);
    // Never faster than the fastest pace, whatever it is handed.
    expect(nextLiveRefreshDelay(1000, "quiet")).toBe(3000);
  });

  test("the pace is a parameter: idle waits 15 s, eases off to a minute, and snaps back to 15 s", () => {
    expect(LIVE_REFRESH_ACTIVE_PACE).toEqual({
      fastestMs: LIVE_REFRESH_FASTEST_MS,
      slowestMs: LIVE_REFRESH_SLOWEST_MS,
    });
    expect(LIVE_REFRESH_IDLE_PACE).toEqual({
      fastestMs: 15000,
      slowestMs: 60000,
    });

    const idle = LIVE_REFRESH_IDLE_PACE;
    const waits = [idle.fastestMs];
    while (waits.at(-1) < idle.slowestMs) {
      waits.push(nextLiveRefreshDelay(waits.at(-1), "quiet", idle));
    }
    expect(waits).toEqual([15000, 22500, 33750, 50625, 60000]);
    expect(nextLiveRefreshDelay(60000, "failed", idle)).toBe(60000);
    expect(nextLiveRefreshDelay(33750, "skipped", idle)).toBe(33750);
    expect(nextLiveRefreshDelay(60000, "changed", idle)).toBe(15000);
    // Never faster than the pace's own fastest wait.
    expect(nextLiveRefreshDelay(3000, "quiet", idle)).toBe(15000);
  });

  test("the backstop pace waits a minute every time a check gets through", () => {
    expect(LIVE_REFRESH_BACKSTOP_PACE).toEqual({
      fastestMs: 60000,
      slowestMs: 60000,
      retry: LIVE_REFRESH_ACTIVE_PACE,
    });
    const backstop = LIVE_REFRESH_BACKSTOP_PACE;
    for (const outcome of ["changed", "quiet", "skipped"]) {
      expect(nextLiveRefreshDelay(60000, outcome, backstop)).toBe(60000);
    }
    // Whatever it is handed, the wait is the minute.
    expect(nextLiveRefreshDelay(3000, "quiet", backstop)).toBe(60000);
    expect(nextLiveRefreshDelay(3000, "changed", backstop)).toBe(60000);
  });

  test("the backstop pace retries a failed check along the live pace, then returns to the minute", () => {
    const backstop = LIVE_REFRESH_BACKSTOP_PACE;
    const waits = [];
    let wait = backstop.fastestMs;
    for (let failures = 0; failures < 5; failures += 1) {
      wait = nextLiveRefreshDelay(wait, "failed", backstop);
      waits.push(wait);
    }
    // The first failure waits the live pace's first backoff, and further
    // ones ease off along it to its slowest and stay there.
    expect(waits).toEqual([4500, 6750, 10125, 15000, 15000]);
    // The first check that gets through, whatever it found, returns to the
    // minute, and a skipped one keeps the retry's wait.
    expect(nextLiveRefreshDelay(15000, "quiet", backstop)).toBe(60000);
    expect(nextLiveRefreshDelay(6750, "quiet", backstop)).toBe(60000);
    expect(nextLiveRefreshDelay(6750, "changed", backstop)).toBe(60000);
    expect(nextLiveRefreshDelay(6750, "skipped", backstop)).toBe(6750);
    // A failure after that starts the retry curve over.
    expect(nextLiveRefreshDelay(60000, "failed", backstop)).toBe(4500);
  });
});
