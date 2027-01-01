import json

LIMIT = 10


def http_scope(*headers):
    return {
        "type": "http",
        "method": "POST",
        "path": "/events/roster-imports",
        "query_string": b"",
        "headers": [(b"host", b"testserver"), *headers],
    }


def body(chunk, *, more_body=False):
    return {"type": "http.request", "body": chunk, "more_body": more_body}


class FakeReceive:
    """Hand out queued messages and count how often the app asked."""

    def __init__(self, *messages):
        self.messages = list(messages)
        self.calls = 0

    async def __call__(self):
        self.calls += 1
        return self.messages.pop(0)


class FakeSend:
    def __init__(self):
        self.messages = []

    async def __call__(self, message):
        self.messages.append(message)


class ReadingApp:
    """Read the whole body like Django does, then answer 200 unless disconnected."""

    def __init__(self, *, extra_receives=0):
        self.called = False
        self.received = []
        self.extra_receives = extra_receives

    async def __call__(self, scope, receive, send):
        self.called = True
        while True:
            message = await receive()
            self.received.append(message)
            if message["type"] == "http.disconnect":
                for _ in range(self.extra_receives):
                    self.received.append(await receive())
                return
            if not message.get("more_body", False):
                break
        await send({"type": "http.response.start", "status": 200, "headers": []})
        await send({"type": "http.response.body", "body": b"ok"})


class PassThroughApp:
    def __init__(self):
        self.calls = []

    async def __call__(self, scope, receive, send):
        self.calls.append((scope, receive, send))


def assert_single_413(test, sent):
    test.assertEqual(
        [message["type"] for message in sent], ["http.response.start", "http.response.body"]
    )
    start, response_body = sent
    test.assertEqual(start["status"], 413)
    headers = dict(start["headers"])
    test.assertEqual(headers[b"content-type"], b"application/json")
    test.assertEqual(headers[b"content-length"], str(len(response_body["body"])).encode())
    test.assertEqual(headers[b"connection"], b"close")
    test.assertEqual(json.loads(response_body["body"]), {"error": "Request body too large"})
