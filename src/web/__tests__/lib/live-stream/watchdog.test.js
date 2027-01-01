/**
 * @jest-environment node
 */

import { connectLiveStream } from "@/lib/live/liveStream";
import {
  resetStream,
  restoreStream,
  openStream,
  fakeOpen,
  handlers,
  connection,
  settle,
  advance,
} from "@/__tests__/lib/live-stream/stream";

describe("live stream connection", () => {
  beforeEach(resetStream);

  afterEach(restoreStream);

  test("a stream that goes silent is down after idleMs and reopens after the backoff", async () => {
    const first = openStream();
    const second = openStream();
    const { open } = fakeOpen(first.response, second.response);
    const on = handlers();
    connection.live = connectLiveStream({ open, ...on, random: () => 0.5 });
    await settle();
    first.send("retry: 2000\n\nevent: ready\ndata: {}\n\n");
    await settle();
    expect(on.onOpen).toHaveBeenCalledTimes(1);

    // Nothing more arrives, not even a ping, as when the connection went
    // half-open. Fifty seconds of that and the read is cancelled.
    await advance(49999);
    expect(first.cancelled()).toBe(0);
    expect(on.onDown).not.toHaveBeenCalled();
    await advance(1);
    expect(first.cancelled()).toBe(1);
    expect(on.onDown.mock.calls).toEqual([["interrupted"]]);

    // It lasted longer than half a minute, so the wait is the initial one.
    await advance(999);
    expect(open).toHaveBeenCalledTimes(1);
    await advance(1);
    expect(open).toHaveBeenCalledTimes(2);
    second.send("event: ready\ndata: {}\n\n");
    await settle();
    expect(on.onOpen).toHaveBeenCalledTimes(2);
    expect(on.onDown).toHaveBeenCalledTimes(1);
  });

  test("pings keep a quiet stream alive past idleMs", async () => {
    const stream = openStream();
    const { open } = fakeOpen(stream.response);
    const on = handlers();
    connection.live = connectLiveStream({ open, ...on });
    await settle();
    stream.send("event: ready\ndata: {}\n\n");
    await settle();

    // A minute and a half of pings and nothing else is a healthy stream.
    for (let i = 0; i < 3; i += 1) {
      await advance(30000);
      stream.send(": ping\n\n");
      await settle();
    }
    expect(on.onDown).not.toHaveBeenCalled();
    expect(stream.cancelled()).toBe(0);

    // The wait restarts from the last ping.
    await advance(49999);
    expect(on.onDown).not.toHaveBeenCalled();
    await advance(1);
    expect(on.onDown).toHaveBeenLastCalledWith("interrupted");
    expect(stream.cancelled()).toBe(1);
    expect(on.onChange).not.toHaveBeenCalled();
  });

  test("a replacement stream that stays silent after a reconnect frame is down after idleMs", async () => {
    // A proxy that buffers the new response holds its bytes back, so the
    // workspace would otherwise go on trusting a stream that says nothing.
    const first = openStream();
    const second = openStream();
    const { open } = fakeOpen(first.response, second.response);
    const on = handlers();
    connection.live = connectLiveStream({ open, ...on, idleMs: 10000 });
    await settle();
    first.send("event: ready\ndata: {}\n\n");
    await settle();
    await advance(6000);
    first.send("event: reconnect\ndata: {}\n\n");
    await settle();
    expect(open).toHaveBeenCalledTimes(2);
    expect(on.onDown).not.toHaveBeenCalled();

    await advance(9999);
    expect(on.onDown).not.toHaveBeenCalled();
    await advance(1);
    expect(on.onDown).toHaveBeenLastCalledWith("interrupted");
    expect(second.cancelled()).toBe(1);
    expect(on.onOpen).toHaveBeenCalledTimes(1);
  });

  test("an open that hangs is aborted after idleMs and counts as down", async () => {
    const { open, signals } = fakeOpen();
    const on = handlers();
    connection.live = connectLiveStream({ open, ...on, random: () => 0.5 });
    await advance(49999);
    expect(signals[0].aborted).toBe(false);
    await advance(1);
    expect(signals[0].aborted).toBe(true);
    expect(on.onDown.mock.calls).toEqual([["unreachable"]]);
    await advance(999);
    expect(open).toHaveBeenCalledTimes(1);
    await advance(1);
    expect(open).toHaveBeenCalledTimes(2);
    expect(signals[1].aborted).toBe(false);
  });

  test("close clears the watchdog, which never fires afterwards", async () => {
    const stream = openStream();
    const { open } = fakeOpen(stream.response);
    const on = handlers();
    connection.live = connectLiveStream({ open, ...on });
    await settle();
    stream.send("event: ready\ndata: {}\n\n");
    await settle();
    await advance(20000);
    expect(jest.getTimerCount()).toBe(1);

    // No timer is left even before the cancelled read has settled.
    connection.live.close();
    expect(jest.getTimerCount()).toBe(0);
    expect(stream.cancelled()).toBe(1);
    await settle();
    await advance(3600000);
    expect(stream.cancelled()).toBe(1);
    expect(on.onDown).not.toHaveBeenCalled();
    expect(open).toHaveBeenCalledTimes(1);
  });
});
