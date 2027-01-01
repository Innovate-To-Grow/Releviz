// Captured before any test installs fake timers, so the suite can let the
// stream machinery's promises settle without advancing the fake clock.

const realSetImmediate = setImmediate;

export async function settle() {
  for (let i = 0; i < 4; i += 1) {
    await new Promise((resolve) => realSetImmediate(resolve));
  }
}

export const STREAM_HEADERS = { "content-type": "text/event-stream" };

// An event-stream response whose body the test feeds by hand.

export function openStream({ cancel = () => {} } = {}) {
  const encoder = new TextEncoder();
  const source = { cancel: jest.fn(cancel) };
  let controller;
  const stream = new ReadableStream({
    start(c) {
      controller = c;
    },
    cancel: source.cancel,
  });
  return {
    response: new Response(stream, { status: 200, headers: STREAM_HEADERS }),
    send: (text) => controller.enqueue(encoder.encode(text)),
    end: () => controller.close(),
    fail: (error) => controller.error(error),
    cancelled: () => source.cancel.mock.calls.length,
  };
}

// A fake fetch that hands out `responses` in order (an Error rejects, and a
// function is called for its response), stays pending once they run out,
// and rejects like fetch does when its signal is aborted.

export function fakeOpen(...responses) {
  const signals = [];
  const open = jest.fn(
    (signal) =>
      new Promise((resolve, reject) => {
        signals.push(signal);
        signal.addEventListener("abort", () =>
          reject(new DOMException("The user aborted a request.", "AbortError")),
        );
        if (responses.length === 0) return;
        const next = responses.shift();
        if (next instanceof Error) reject(next);
        else resolve(typeof next === "function" ? next() : next);
      }),
  );
  return { open, signals };
}

export function handlers() {
  return {
    onOpen: jest.fn(),
    onChange: jest.fn(),
    onDown: jest.fn(),
    onUnavailable: jest.fn(),
  };
}

export async function advance(ms) {
  await jest.advanceTimersByTimeAsync(ms);
  await settle();
}

export const connection = { live: null };

export const resetStream = () => {
  jest.useFakeTimers({ doNotFake: ["nextTick", "queueMicrotask"] });
};

export const restoreStream = () => {
  connection.live?.close();
  connection.live = null;
  jest.useRealTimers();
};
