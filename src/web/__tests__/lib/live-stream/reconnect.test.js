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

  test("reports ready and each change", async () => {
    const stream = openStream();
    const { open } = fakeOpen(stream.response);
    const on = handlers();
    connection.live = connectLiveStream({ open, ...on });
    expect(open).toHaveBeenCalledTimes(1);
    await settle();

    stream.send('retry: 2000\n\nevent: ready\ndata: {"eventId": 7}\n\n');
    await settle();
    expect(on.onOpen).toHaveBeenCalledTimes(1);
    expect(on.onChange).not.toHaveBeenCalled();

    stream.send('event: changed\ndata: {"at": "t1"}\n\n: ping\n\n');
    await settle();
    expect(on.onChange).toHaveBeenCalledTimes(1);
    // A frame split across chunks is one change, and frames the client does
    // not know are ignored.
    stream.send("event: chan");
    stream.send('ged\ndata: {"at": "t2"}\n\nevent: other\ndata: {}\n\n');
    await settle();
    expect(on.onChange).toHaveBeenCalledTimes(2);
    expect(on.onOpen).toHaveBeenCalledTimes(1);
    expect(on.onDown).not.toHaveBeenCalled();
    expect(on.onUnavailable).not.toHaveBeenCalled();
    expect(open).toHaveBeenCalledTimes(1);
  });

  test("reconnects at once on a reconnect frame after a connection that lasted, else after the backoff", async () => {
    const first = openStream();
    const second = openStream();
    const third = openStream();
    const { open } = fakeOpen(first.response, second.response, third.response);
    const on = handlers();
    connection.live = connectLiveStream({ open, ...on, random: () => 0.5 });
    await settle();
    first.send("event: ready\ndata: {}\n\n");
    await settle();
    expect(on.onOpen).toHaveBeenCalledTimes(1);

    // Six seconds in, the server asks for a fresh stream: the old body is
    // cancelled and the new request goes out at once, with no "down".
    await advance(6000);
    first.send("event: reconnect\ndata: {}\n\n");
    await settle();
    expect(first.cancelled()).toBe(1);
    expect(open).toHaveBeenCalledTimes(2);
    expect(on.onDown).not.toHaveBeenCalled();
    second.send("event: ready\ndata: {}\n\n");
    await settle();
    expect(on.onOpen).toHaveBeenCalledTimes(2);

    // A reconnect after only a second waits the current backoff instead.
    await advance(1000);
    second.send("event: reconnect\ndata: {}\n\n");
    await settle();
    expect(second.cancelled()).toBe(1);
    expect(open).toHaveBeenCalledTimes(2);
    await advance(999);
    expect(open).toHaveBeenCalledTimes(2);
    await advance(1);
    expect(open).toHaveBeenCalledTimes(3);
    expect(on.onDown).not.toHaveBeenCalled();
  });
});
