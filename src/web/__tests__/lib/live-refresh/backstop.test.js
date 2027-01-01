/**
 * @jest-environment jsdom
 */

import { LIVE_REFRESH_BACKSTOP_PACE } from "@/lib/live/liveRefresh";
import {
  resetClock,
  restoreClock,
  start,
  tick,
} from "@/__tests__/lib/live-refresh/clock";

describe("live refresh scheduler", () => {
  beforeEach(resetClock);

  afterEach(restoreClock);

  test("the backstop pace checks every minute, and hurry never pulls a check in under it", async () => {
    const outcomes = ["changed", "quiet", "quiet"];
    const { check, scheduler } = start(() => outcomes.shift() || "changed", {
      pace: LIVE_REFRESH_BACKSTOP_PACE,
    });
    await tick(59999);
    expect(check).toHaveBeenCalledTimes(0);
    await tick(1);
    expect(check).toHaveBeenCalledTimes(1);
    await tick(60000);
    expect(check).toHaveBeenCalledTimes(2);
    await tick(1000);
    scheduler.hurry();
    await tick(58999);
    expect(check).toHaveBeenCalledTimes(2);
    await tick(1);
    expect(check).toHaveBeenCalledTimes(3);
    // A wake still checks at once, and the minute starts over after it.
    scheduler.wake();
    await tick(0);
    expect(check).toHaveBeenCalledTimes(4);
    await tick(59999);
    expect(check).toHaveBeenCalledTimes(4);
    await tick(1);
    expect(check).toHaveBeenCalledTimes(5);
  });

  test("on the backstop pace a failed check is tried again 4.5 s later, not a minute later", async () => {
    const outcomes = ["failed", "failed", "quiet"];
    const { check } = start(() => outcomes.shift() || "quiet", {
      pace: LIVE_REFRESH_BACKSTOP_PACE,
    });
    await tick(60000);
    expect(check).toHaveBeenCalledTimes(1);
    await tick(4499);
    expect(check).toHaveBeenCalledTimes(1);
    await tick(1);
    expect(check).toHaveBeenCalledTimes(2);
    // Still failing, it eases off along the live pace ...
    await tick(6749);
    expect(check).toHaveBeenCalledTimes(2);
    await tick(1);
    expect(check).toHaveBeenCalledTimes(3);
    // ... and once a check gets through, the backstop waits its minute again.
    await tick(59999);
    expect(check).toHaveBeenCalledTimes(3);
    await tick(1);
    expect(check).toHaveBeenCalledTimes(4);
  });
});
