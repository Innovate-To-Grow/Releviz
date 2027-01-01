/**
 * @jest-environment jsdom
 */

import { LIVE_REFRESH_IDLE_PACE } from "@/lib/live/liveRefresh";
import {
  resetClock,
  restoreClock,
  start,
  tick,
  tab,
} from "@/__tests__/lib/live-refresh/clock";

describe("live refresh scheduler", () => {
  beforeEach(resetClock);

  afterEach(restoreClock);

  test("checks at the fastest pace first and eases off while nothing changes", async () => {
    const { check } = start("quiet");
    await tick(2999);
    expect(check).toHaveBeenCalledTimes(0);
    await tick(1);
    expect(check).toHaveBeenCalledTimes(1);
    await tick(4499);
    expect(check).toHaveBeenCalledTimes(1);
    await tick(1);
    expect(check).toHaveBeenCalledTimes(2);
    await tick(6750);
    expect(check).toHaveBeenCalledTimes(3);
  });

  test("returns to the fastest pace after a check that loaded something", async () => {
    const outcomes = ["quiet", "quiet", "changed", "quiet"];
    const { check } = start(() => outcomes.shift());
    await tick(3000 + 4500 + 6750);
    expect(check).toHaveBeenCalledTimes(3);
    await tick(2999);
    expect(check).toHaveBeenCalledTimes(3);
    await tick(1);
    expect(check).toHaveBeenCalledTimes(4);
    // The quiet check after that eases off from the fastest again.
    await tick(4500);
    expect(check).toHaveBeenCalledTimes(5);
  });

  test("keeps its pace after a skipped check and eases off after a failed one", async () => {
    const outcomes = ["quiet", "skipped", "failed"];
    const { check } = start(() => outcomes.shift() || "quiet");
    await tick(3000 + 4500);
    expect(check).toHaveBeenCalledTimes(2);
    await tick(4500);
    expect(check).toHaveBeenCalledTimes(3);
    await tick(6750);
    expect(check).toHaveBeenCalledTimes(4);
  });

  test("never checks a hidden tab; wake checks at once and restarts the pace", async () => {
    tab.visible = false;
    const { check, scheduler } = start("quiet");
    await tick(3000 * 4);
    expect(check).not.toHaveBeenCalled();

    tab.visible = true;
    scheduler.wake();
    await tick(0);
    expect(check).toHaveBeenCalledTimes(1);
    await tick(4499);
    expect(check).toHaveBeenCalledTimes(1);
    await tick(1);
    expect(check).toHaveBeenCalledTimes(2);
  });

  test("uses the document's visibility by default", async () => {
    const { check } = start("quiet", { isVisible: undefined });
    await tick(3000);
    expect(check).toHaveBeenCalledTimes(1);
  });

  test("runs on the idle pace when asked: 15 s first, easing off to a minute", async () => {
    const { check, scheduler } = start("quiet", {
      pace: LIVE_REFRESH_IDLE_PACE,
    });
    await tick(14999);
    expect(check).toHaveBeenCalledTimes(0);
    await tick(1);
    expect(check).toHaveBeenCalledTimes(1);
    await tick(22499);
    expect(check).toHaveBeenCalledTimes(1);
    await tick(1);
    expect(check).toHaveBeenCalledTimes(2);
    // Hurry and wake restart from the pace's own fastest wait.
    scheduler.hurry();
    await tick(15000);
    expect(check).toHaveBeenCalledTimes(3);
    scheduler.wake();
    await tick(0);
    expect(check).toHaveBeenCalledTimes(4);
    await tick(22500);
    expect(check).toHaveBeenCalledTimes(5);
  });
});
