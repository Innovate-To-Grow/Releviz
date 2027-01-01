/**
 * @jest-environment jsdom
 */

import { attachLiveRefreshTriggers } from "@/lib/live/liveRefresh";

describe("live refresh triggers", () => {
  let detach = null;

  afterEach(() => {
    detach?.();
    detach = null;
    delete document.visibilityState;
  });

  function setTabVisibility(state) {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => state,
    });
  }

  test("wakes on a shown tab, focus, and the network returning, and hurries on activity", () => {
    const scheduler = { wake: jest.fn(), hurry: jest.fn() };
    detach = attachLiveRefreshTriggers(scheduler);

    setTabVisibility("hidden");
    document.dispatchEvent(new Event("visibilitychange"));
    expect(scheduler.wake).not.toHaveBeenCalled();
    setTabVisibility("visible");
    document.dispatchEvent(new Event("visibilitychange"));
    expect(scheduler.wake).toHaveBeenCalledTimes(1);
    window.dispatchEvent(new Event("focus"));
    window.dispatchEvent(new Event("online"));
    expect(scheduler.wake).toHaveBeenCalledTimes(3);

    document.dispatchEvent(new Event("pointerdown"));
    document.dispatchEvent(new Event("keydown"));
    expect(scheduler.hurry).toHaveBeenCalledTimes(2);
    expect(scheduler.wake).toHaveBeenCalledTimes(3);

    // Detached, nothing reaches the scheduler any more.
    detach();
    detach = null;
    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("focus"));
    window.dispatchEvent(new Event("online"));
    document.dispatchEvent(new Event("pointerdown"));
    document.dispatchEvent(new Event("keydown"));
    expect(scheduler.wake).toHaveBeenCalledTimes(3);
    expect(scheduler.hurry).toHaveBeenCalledTimes(2);
  });

  test("ignores activity when asked, and still detaches cleanly", () => {
    const scheduler = { wake: jest.fn(), hurry: jest.fn() };
    detach = attachLiveRefreshTriggers(scheduler, { activity: false });

    document.dispatchEvent(new Event("pointerdown"));
    document.dispatchEvent(new Event("keydown"));
    expect(scheduler.hurry).not.toHaveBeenCalled();
    window.dispatchEvent(new Event("focus"));
    expect(scheduler.wake).toHaveBeenCalledTimes(1);

    detach();
    detach = null;
    window.dispatchEvent(new Event("online"));
    expect(scheduler.wake).toHaveBeenCalledTimes(1);
  });
});
