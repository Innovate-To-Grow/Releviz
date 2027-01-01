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

  test("backs off after the body ends, a rejected open, or a read error, caps the wait, and resets after a long connection", async () => {
    const streams = [
      openStream(),
      openStream(),
      openStream(),
      openStream(),
      openStream(),
    ];
    const { open } = fakeOpen(
      streams[0].response,
      new TypeError("Failed to fetch"),
      streams[1].response,
      streams[2].response,
      streams[3].response,
      streams[4].response,
    );
    const on = handlers();
    const random = jest
      .fn()
      .mockReturnValueOnce(0)
      .mockReturnValueOnce(1)
      .mockReturnValue(0.5);
    connection.live = connectLiveStream({
      open,
      ...on,
      backoffMs: { initial: 1000, max: 3000 },
      random,
    });
    await settle();

    // The body ends: down, and the first wait is a second less its jitter.
    streams[0].end();
    await settle();
    expect(on.onDown).toHaveBeenLastCalledWith("ended");
    await advance(749);
    expect(open).toHaveBeenCalledTimes(1);
    await advance(1);
    expect(open).toHaveBeenCalledTimes(2);

    // The open itself fails: two seconds plus its jitter.
    expect(on.onDown).toHaveBeenLastCalledWith("unreachable");
    await advance(2499);
    expect(open).toHaveBeenCalledTimes(2);
    await advance(1);
    expect(open).toHaveBeenCalledTimes(3);

    // A read error: the wait is capped at three seconds now.
    streams[1].fail(new Error("connection reset"));
    await settle();
    expect(on.onDown).toHaveBeenLastCalledWith("interrupted");
    await advance(2999);
    expect(open).toHaveBeenCalledTimes(3);
    await advance(1);
    expect(open).toHaveBeenCalledTimes(4);

    // And stays there.
    streams[2].end();
    await settle();
    await advance(2999);
    expect(open).toHaveBeenCalledTimes(4);
    await advance(1);
    expect(open).toHaveBeenCalledTimes(5);

    // A connection that lived half a minute puts the backoff back to the
    // initial wait.
    await advance(30000);
    streams[3].end();
    await settle();
    await advance(999);
    expect(open).toHaveBeenCalledTimes(5);
    await advance(1);
    expect(open).toHaveBeenCalledTimes(6);
    expect(on.onDown).toHaveBeenCalledTimes(5);
    expect(on.onOpen).not.toHaveBeenCalled();
    expect(on.onUnavailable).not.toHaveBeenCalled();
  });
});
