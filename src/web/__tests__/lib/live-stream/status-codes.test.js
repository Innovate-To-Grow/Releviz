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

  test("waits the Retry-After of a 204 or 429, clamped, and unavailableMs without a usable one", async () => {
    const declined = (status, retryAfter) =>
      new Response(null, {
        status,
        headers: retryAfter === undefined ? {} : { "Retry-After": retryAfter },
      });
    const stream = openStream();
    const { open } = fakeOpen(
      () => declined(204, "60"),
      () => declined(204),
      () => declined(204, "0"),
      () => declined(204, "5000"),
      () => declined(204, "Sat, 26 Sep 2026 12:00:00 GMT"),
      () => declined(429, "30"),
      () => declined(429),
      stream.response,
    );
    const on = handlers();
    connection.live = connectLiveStream({ open, ...on, unavailableMs: 5000 });
    await settle();
    expect(on.onUnavailable).toHaveBeenCalledTimes(1);

    const expectNextOpenAfter = async (ms, count) => {
      await advance(ms - 1);
      expect(open).toHaveBeenCalledTimes(count - 1);
      await advance(1);
      expect(open).toHaveBeenCalledTimes(count);
    };
    // The header is in seconds.
    await expectNextOpenAfter(60000, 2);
    // No header: the default.
    await expectNextOpenAfter(5000, 3);
    // Never sooner than a second, never later than fifteen minutes.
    await expectNextOpenAfter(1000, 4);
    await expectNextOpenAfter(900000, 5);
    // A date rather than a number of seconds: the default again.
    await expectNextOpenAfter(5000, 6);
    // A 429 is read the same way, with or without the header, and this time
    // the stream is there.
    await expectNextOpenAfter(30000, 7);
    await expectNextOpenAfter(5000, 8);
    expect(on.onUnavailable).toHaveBeenCalledTimes(7);

    stream.send("event: ready\ndata: {}\n\n");
    await settle();
    expect(on.onOpen).toHaveBeenCalledTimes(1);
    expect(on.onDown).not.toHaveBeenCalled();
    expect(on.onUnavailable).toHaveBeenCalledTimes(7);
  });

  test.each([400, 405, 406, 409, 410, 413, 415, 422])(
    "waits unavailableMs after a %i, whatever its Retry-After, without counting it as down",
    async (status) => {
      const stream = openStream();
      const { open } = fakeOpen(
        () => new Response(null, { status, headers: { "Retry-After": "1" } }),
        stream.response,
      );
      const on = handlers();
      connection.live = connectLiveStream({ open, ...on, unavailableMs: 5000 });
      await settle();
      expect(on.onUnavailable).toHaveBeenCalledTimes(1);
      await advance(4999);
      expect(open).toHaveBeenCalledTimes(1);
      await advance(1);
      expect(open).toHaveBeenCalledTimes(2);
      stream.send("event: ready\ndata: {}\n\n");
      await settle();
      expect(on.onOpen).toHaveBeenCalledTimes(1);
      expect(on.onUnavailable).toHaveBeenCalledTimes(1);
      expect(on.onDown).not.toHaveBeenCalled();
    },
  );

  test.each([401, 403, 404])("stops for good after a %i", async (status) => {
    const { open } = fakeOpen(new Response(null, { status }));
    const on = handlers();
    connection.live = connectLiveStream({ open, ...on });
    await settle();
    expect(on.onUnavailable).toHaveBeenCalledTimes(1);
    await advance(3600000);
    expect(open).toHaveBeenCalledTimes(1);
    expect(on.onUnavailable).toHaveBeenCalledTimes(1);
    expect(on.onDown).not.toHaveBeenCalled();
  });
});
