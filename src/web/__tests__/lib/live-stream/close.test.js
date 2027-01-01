/**
 * @jest-environment node
 */

import { connectLiveStream } from "@/lib/live/liveStream";
import {
  resetStream,
  restoreStream,
  fakeOpen,
  handlers,
  connection,
  advance,
  openStream,
  settle,
} from "@/__tests__/lib/live-stream/stream";

describe("live stream connection", () => {
  beforeEach(resetStream);

  afterEach(restoreStream);

  test("close aborts a pending open and never retries", async () => {
    const { open, signals } = fakeOpen();
    const on = handlers();
    connection.live = connectLiveStream({ open, ...on });
    expect(signals[0].aborted).toBe(false);
    connection.live.close();
    expect(signals[0].aborted).toBe(true);
    await advance(60000);
    expect(open).toHaveBeenCalledTimes(1);
    expect(on.onDown).not.toHaveBeenCalled();
    expect(on.onUnavailable).not.toHaveBeenCalled();
  });

  test("close cancels the reader and silences a chunk that was already on its way", async () => {
    const stream = openStream({
      cancel: () => {
        throw new Error("already gone");
      },
    });
    const { open } = fakeOpen(stream.response);
    const on = handlers();
    connection.live = connectLiveStream({ open, ...on, random: () => 0.5 });
    await settle();
    stream.send("event: ready\ndata: {}\n\n");
    await settle();
    expect(on.onOpen).toHaveBeenCalledTimes(1);

    // The chunk resolves the pending read before close runs, and the
    // source's own cancel failing is nobody's concern.
    stream.send("event: changed\ndata: {}\n\n");
    connection.live.close();
    expect(stream.cancelled()).toBe(1);
    await settle();
    await advance(60000);
    expect(on.onChange).not.toHaveBeenCalled();
    expect(on.onDown).not.toHaveBeenCalled();
    expect(open).toHaveBeenCalledTimes(1);
  });

  test("close just after a declined answer arrives silences its callback", async () => {
    // The open has resolved, but the attempt has not yet looked at it when
    // the caller closes.
    const { open } = fakeOpen(
      new Response(null, { status: 204, headers: { "Retry-After": "1" } }),
    );
    const on = handlers();
    connection.live = connectLiveStream({ open, ...on });
    connection.live.close();
    await settle();
    await advance(60000);
    expect(on.onUnavailable).not.toHaveBeenCalled();
    expect(open).toHaveBeenCalledTimes(1);
  });

  test("close during a backoff wait ends the retries", async () => {
    const stream = openStream();
    const { open } = fakeOpen(stream.response);
    const on = handlers();
    connection.live = connectLiveStream({ open, ...on, random: () => 0.5 });
    await settle();
    stream.end();
    await settle();
    expect(on.onDown).toHaveBeenCalledTimes(1);
    await advance(500);
    connection.live.close();
    await advance(60000);
    expect(open).toHaveBeenCalledTimes(1);
  });
});
