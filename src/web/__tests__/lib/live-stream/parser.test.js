/**
 * @jest-environment node
 */

import { createEventStreamParser } from "@/lib/live/liveStream";

describe("event stream parser", () => {
  test("parses fields, comments, multi-line data, and lines split across chunks", () => {
    const parser = createEventStreamParser();
    // A comment block and a retry alone dispatch nothing, but the retry is
    // remembered for the messages that follow.
    expect(parser.push(": ping\n\nretry: 2000\n\n")).toEqual([]);
    expect(parser.push('event: ready\ndata: {"eventId": 7}\n\n')).toEqual([
      { event: "ready", data: '{"eventId": 7}', id: null, retry: 2000 },
    ]);
    // Data alone is a "message"; data lines join with newlines; a value
    // loses one leading space and no more; a field without a colon has an
    // empty value; unknown fields and an invalid retry are ignored.
    expect(
      parser.push(
        "data: first\ndata:  second\ndata\nid: 5\nretry: soon\nfoo: bar\n\n",
      ),
    ).toEqual([
      { event: "message", data: "first\n second\n", id: "5", retry: 2000 },
    ]);
    // An event without data still dispatches, with empty data.
    expect(parser.push("event: reconnect\n\n")).toEqual([
      { event: "reconnect", data: "", id: "5", retry: 2000 },
    ]);
    expect(parser.push("retry: 10\ndata:x\n\n")).toEqual([
      { event: "message", data: "x", id: "5", retry: 10 },
    ]);
    // A line split across chunks waits for its end, and so does a CRLF pair
    // split between chunks; a lone carriage return ends a line too.
    expect(parser.push("event: chan")).toEqual([]);
    expect(parser.push("ged\r\ndata: a\r")).toEqual([]);
    expect(parser.push("\ndata: b\r\r\n")).toEqual([
      { event: "changed", data: "a\nb", id: "5", retry: 10 },
    ]);
    expect(parser.push("data: c\r\r")).toEqual([]);
    expect(parser.push("\n")).toEqual([
      { event: "message", data: "c", id: "5", retry: 10 },
    ]);
  });
});
