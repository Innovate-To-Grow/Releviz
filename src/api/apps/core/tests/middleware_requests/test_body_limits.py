from django.test import SimpleTestCase

from apps.core.middleware.request_body_limit import RequestBodyLimitMiddleware
from apps.core.tests.middleware_requests.fixtures import (
    LIMIT,
    FakeReceive,
    FakeSend,
    ReadingApp,
    assert_single_413,
    body,
    http_scope,
)


class BodyLimitsTests(SimpleTestCase):
    async def test_small_body_passes_through_untouched(self):
        messages = [body(b"abc", more_body=True), body(b"defg")]
        receive = FakeReceive(*messages)
        send = FakeSend()
        app = ReadingApp()

        await RequestBodyLimitMiddleware(app, max_bytes=LIMIT)(
            http_scope((b"content-length", b"7")), receive, send
        )

        self.assertEqual(len(app.received), 2)
        for received, original in zip(app.received, messages, strict=True):
            self.assertIs(received, original)
        self.assertEqual(messages, [body(b"abc", more_body=True), body(b"defg")])
        self.assertEqual([message.get("status") for message in send.messages], [200, None])
        self.assertEqual(send.messages[1]["body"], b"ok")

    async def test_declared_oversize_length_is_refused_without_calling_the_app(self):
        receive = FakeReceive()
        send = FakeSend()
        app = ReadingApp()

        await RequestBodyLimitMiddleware(app, max_bytes=LIMIT)(
            http_scope((b"content-length", b"11")), receive, send
        )

        self.assertFalse(app.called)
        self.assertEqual(receive.calls, 0)
        assert_single_413(self, send.messages)

    async def test_oversize_chunked_body_gets_one_413_and_the_app_sees_a_disconnect(self):
        receive = FakeReceive(body(b"123456", more_body=True), body(b"78901", more_body=True))
        send = FakeSend()
        # Further reads after the refusal must not reach the server again.
        app = ReadingApp(extra_receives=2)

        await RequestBodyLimitMiddleware(app, max_bytes=LIMIT)(
            http_scope((b"transfer-encoding", b"chunked")), receive, send
        )

        self.assertEqual(
            [message["type"] for message in app.received],
            ["http.request", "http.disconnect", "http.disconnect", "http.disconnect"],
        )
        self.assertEqual(receive.calls, 2)
        assert_single_413(self, send.messages)

    async def test_body_exactly_at_the_limit_passes(self):
        messages = [body(b"12345", more_body=True), body(b"67890")]
        receive = FakeReceive(*[dict(message) for message in messages])
        send = FakeSend()
        app = ReadingApp()

        await RequestBodyLimitMiddleware(app, max_bytes=LIMIT)(
            http_scope((b"content-length", str(LIMIT).encode())), receive, send
        )

        self.assertEqual(app.received, messages)
        self.assertEqual(send.messages[0]["status"], 200)

    async def test_understated_length_is_still_counted(self):
        receive = FakeReceive(body(b"12345678901"))
        send = FakeSend()
        app = ReadingApp()

        await RequestBodyLimitMiddleware(app, max_bytes=LIMIT)(
            http_scope((b"content-length", b"3")), receive, send
        )

        self.assertEqual(app.received, [{"type": "http.disconnect"}])
        assert_single_413(self, send.messages)

    async def test_non_numeric_length_is_left_to_the_server_and_counting_still_applies(self):
        receive = FakeReceive(body(b"x" * (LIMIT + 1)))
        send = FakeSend()
        app = ReadingApp()

        await RequestBodyLimitMiddleware(app, max_bytes=LIMIT)(
            http_scope((b"content-length", b"lots")), receive, send
        )

        self.assertTrue(app.called)
        self.assertEqual(app.received, [{"type": "http.disconnect"}])
        assert_single_413(self, send.messages)

    async def test_server_disconnect_and_empty_messages_pass_through(self):
        # Django keeps listening for the client to go away after the body.
        receive = FakeReceive({"type": "http.request"}, {"type": "http.disconnect"})
        send = FakeSend()
        received = []

        async def app(scope, receive, send):
            received.append(await receive())
            received.append(await receive())

        await RequestBodyLimitMiddleware(app, max_bytes=LIMIT)(
            {"type": "http", "method": "GET", "path": "/health"}, receive, send
        )

        self.assertEqual(received, [{"type": "http.request"}, {"type": "http.disconnect"}])
        self.assertEqual(send.messages, [])
