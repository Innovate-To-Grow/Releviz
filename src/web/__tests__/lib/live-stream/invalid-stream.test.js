/**
 * @jest-environment node
 */

import { connectLiveStream } from "@/lib/live/liveStream";
import {
  resetStream,
  restoreStream,
  fakeOpen,
  STREAM_HEADERS,
  handlers,
  connection,
  settle,
  advance,
} from "@/__tests__/lib/live-stream/stream";

describe("live stream connection", () => {
  beforeEach(resetStream);

  afterEach(restoreStream);

  test("a 200 that is not an event stream counts as down, as do a 408 and every 5xx", async () => {
    const { open } = fakeOpen(
      () =>
        new Response("{}", {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
      () =>
        new Response(
          new ReadableStream({
            start(controller) {
              controller.close();
            },
          }),
          { status: 200 },
        ),
      () => new Response(null, { status: 200, headers: STREAM_HEADERS }),
      () => new Response(null, { status: 408 }),
      () => new Response(null, { status: 500 }),
      () => new Response(null, { status: 502 }),
      () => new Response(null, { status: 503 }),
    );
    const on = handlers();
    connection.live = connectLiveStream({
      open,
      ...on,
      backoffMs: { initial: 100, max: 100 },
      random: () => 0.5,
    });
    await settle();
    for (let count = 2; count <= 8; count += 1) {
      await advance(100);
      expect(open).toHaveBeenCalledTimes(count);
    }
    expect(on.onDown.mock.calls).toEqual([
      ["not an event stream"],
      ["not an event stream"],
      ["not an event stream"],
      ["HTTP 408"],
      ["HTTP 500"],
      ["HTTP 502"],
      ["HTTP 503"],
    ]);
    expect(on.onOpen).not.toHaveBeenCalled();
    expect(on.onUnavailable).not.toHaveBeenCalled();
  });
});
