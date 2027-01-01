/**
 * @jest-environment jsdom
 */

import {
  resetClock,
  restoreClock,
  start,
  tick,
} from "@/__tests__/lib/live-refresh/clock";

describe("live refresh scheduler", () => {
  beforeEach(resetClock);

  afterEach(restoreClock);

  test("hurry pulls a far-off check in and restarts the pace, but leaves a near one its slot", async () => {
    const { check, scheduler } = start("quiet");
    // Two quiet checks: the third would wait 6.75 s.
    await tick(3000 + 4500);
    expect(check).toHaveBeenCalledTimes(2);
    await tick(1000);
    scheduler.hurry();
    await tick(2999);
    expect(check).toHaveBeenCalledTimes(2);
    await tick(1);
    expect(check).toHaveBeenCalledTimes(3);

    // The next check is 4.5 s out; 2 s later it is within the fastest pace,
    // so it keeps its slot, but the pace after it starts from the fastest.
    await tick(2000);
    scheduler.hurry();
    await tick(2499);
    expect(check).toHaveBeenCalledTimes(3);
    await tick(1);
    expect(check).toHaveBeenCalledTimes(4);
    await tick(4499);
    expect(check).toHaveBeenCalledTimes(4);
    await tick(1);
    expect(check).toHaveBeenCalledTimes(5);
  });

  test("stop cancels the pending check and a check still running cannot revive the chain", async () => {
    let release;
    const { check, scheduler } = start(
      () =>
        new Promise((resolve) => {
          release = resolve;
        }),
    );
    await tick(3000);
    expect(check).toHaveBeenCalledTimes(1);
    scheduler.stop();
    release("changed");
    await tick(60000);
    expect(check).toHaveBeenCalledTimes(1);
  });

  test("a wake during a running check runs one more check after it, not a concurrent one", async () => {
    const releases = [];
    const { check, scheduler } = start(
      () =>
        new Promise((resolve) => {
          releases.push(resolve);
        }),
    );
    await tick(3000);
    expect(check).toHaveBeenCalledTimes(1);
    // Two wakes while the check runs are one follow-up, and nothing starts
    // until the running check is done.
    scheduler.wake();
    scheduler.wake();
    await tick(1000);
    expect(check).toHaveBeenCalledTimes(1);
    releases[0]("quiet");
    await tick(0);
    expect(check).toHaveBeenCalledTimes(2);
    // The follow-up starts the pace over from the fastest wait, so a quiet
    // outcome puts the next check 4.5 s on, then 6.75 s on.
    releases[1]("quiet");
    await tick(4499);
    expect(check).toHaveBeenCalledTimes(2);
    await tick(1);
    expect(check).toHaveBeenCalledTimes(3);
    releases[2]("quiet");
    await tick(6749);
    expect(check).toHaveBeenCalledTimes(3);
    await tick(1);
    expect(check).toHaveBeenCalledTimes(4);
  });

  test("stop drops a coalesced rerun", async () => {
    const releases = [];
    const { check, scheduler } = start(
      () =>
        new Promise((resolve) => {
          releases.push(resolve);
        }),
    );
    await tick(3000);
    expect(check).toHaveBeenCalledTimes(1);
    scheduler.wake();
    scheduler.stop();
    releases[0]("changed");
    await tick(60000);
    expect(check).toHaveBeenCalledTimes(1);
    // Started again, the scheduler owes no follow-up from before the stop:
    // the next check keeps to the pace instead of running twice.
    scheduler.start();
    await tick(3000);
    expect(check).toHaveBeenCalledTimes(2);
    releases[1]("quiet");
    await tick(0);
    expect(check).toHaveBeenCalledTimes(2);
    await tick(4500);
    expect(check).toHaveBeenCalledTimes(3);
  });
});
