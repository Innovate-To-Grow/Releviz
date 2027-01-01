/**
 * Parses the text/event-stream wire format incrementally. `push` takes the
 * next piece of text (a chunk may end in the middle of a line, which is kept
 * for the next push) and returns the messages it completed: the event name
 * (`message` when the server named none), the data with several data lines
 * joined by newlines, and the last `id` and `retry` the stream has sent.
 * Comment lines are dropped, and a blank line dispatches only when the block
 * named an event or carried data.
 */
export function createEventStreamParser() {
  let pending = "";
  let event = "";
  let data = null;
  let id = null;
  let retry = null;

  const handleLine = (line, messages) => {
    if (line === "") {
      if (event || data !== null) {
        messages.push({
          event: event || "message",
          data: data ?? "",
          id,
          retry,
        });
      }
      event = "";
      data = null;
      return;
    }
    if (line.startsWith(":")) return;
    const colon = line.indexOf(":");
    const field = colon === -1 ? line : line.slice(0, colon);
    let value = colon === -1 ? "" : line.slice(colon + 1);
    if (value.startsWith(" ")) value = value.slice(1);
    if (field === "event") event = value;
    else if (field === "data")
      data = data === null ? value : `${data}\n${value}`;
    else if (field === "id") id = value;
    else if (field === "retry" && /^\d+$/.test(value)) retry = Number(value);
  };

  return {
    push(text) {
      pending += text;
      // A trailing carriage return may be the first half of a CRLF pair whose
      // second half is in the next chunk, so it waits there.
      const tail = pending.endsWith("\r") ? "\r" : "";
      const lines = pending
        .slice(0, pending.length - tail.length)
        .split(/\r\n|\n|\r/);
      pending = lines.pop() + tail;
      const messages = [];
      for (const line of lines) handleLine(line, messages);
      return messages;
    },
  };
}
