from django.core.asgi import get_asgi_application
from django.test import SimpleTestCase

from apps.core.middleware.request_body_limit import RequestBodyLimitMiddleware
from apps.core.tests.middleware_requests.fixtures import (
    LIMIT,
    FakeReceive,
    FakeSend,
    PassThroughApp,
    assert_single_413,
    body,
    http_scope,
)


class ProtocolsTests(SimpleTestCase):
    async def test_lifespan_startup_and_shutdown_are_answered_without_reaching_the_app(self):
        # Django raises on a lifespan scope, which Sentry reports on every worker boot.
        app = PassThroughApp()
        receive = FakeReceive({"type": "lifespan.startup"}, {"type": "lifespan.shutdown"})
        send = FakeSend()

        await RequestBodyLimitMiddleware(app, max_bytes=LIMIT)(
            {"type": "lifespan", "asgi": {"version": "3.0"}}, receive, send
        )

        self.assertEqual(app.calls, [])
        self.assertEqual(receive.calls, 2)
        self.assertEqual(
            send.messages,
            [{"type": "lifespan.startup.complete"}, {"type": "lifespan.shutdown.complete"}],
        )

    async def test_lifespan_messages_outside_the_spec_do_not_end_the_handshake(self):
        app = PassThroughApp()
        receive = FakeReceive({"type": "lifespan.unknown"}, {"type": "lifespan.shutdown"})
        send = FakeSend()

        await RequestBodyLimitMiddleware(app, max_bytes=LIMIT)({"type": "lifespan"}, receive, send)

        self.assertEqual(app.calls, [])
        self.assertEqual(receive.calls, 2)
        self.assertEqual(send.messages, [{"type": "lifespan.shutdown.complete"}])

    async def test_websocket_scope_passes_straight_through(self):
        app = PassThroughApp()
        receive = FakeReceive()
        send = FakeSend()
        scope = {"type": "websocket", "headers": [(b"content-length", b"999")]}

        await RequestBodyLimitMiddleware(app, max_bytes=LIMIT)(scope, receive, send)

        self.assertEqual(len(app.calls), 1)
        app_scope, app_receive, app_send = app.calls[0]
        self.assertIs(app_scope, scope)
        self.assertIs(app_receive, receive)
        self.assertIs(app_send, send)
        self.assertEqual(receive.calls, 0)
        self.assertEqual(send.messages, [])

    async def test_django_abandons_the_read_and_sends_nothing_of_its_own(self):
        receive = FakeReceive(
            body(b"x" * 6, more_body=True),
            body(b"x" * 6, more_body=True),
        )
        send = FakeSend()

        await RequestBodyLimitMiddleware(get_asgi_application(), max_bytes=LIMIT)(
            http_scope((b"content-type", b"application/json")), receive, send
        )

        self.assertEqual(receive.calls, 2)
        assert_single_413(self, send.messages)
