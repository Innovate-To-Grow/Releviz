import asyncio

from django.test import SimpleTestCase

from apps.scheduling.services.live.listener import PostgresListener
from apps.scheduling.tests.live_notifications.postgres import (
    HOLD,
    FakeAsyncConnection,
    FakeBroker,
    FakeConnector,
    RecordedSleep,
)


class PostgresListenerTests(SimpleTestCase):
    def listener(self, broker, connector, **options):
        sleep = RecordedSleep()
        return PostgresListener(broker, connect=connector, sleep=sleep, **options), sleep

    async def test_listens_and_publishes_integer_payloads(self):
        broker = FakeBroker()
        conn = FakeAsyncConnection(["7", "12"])
        connector = FakeConnector([conn])
        listener, sleep = self.listener(broker, connector)

        with self.assertLogs("releviz.live", level="INFO") as logs:
            listener.start()
            await connector.idle.wait()
            await listener.stop()

        self.assertEqual(conn.executed, ["LISTEN releviz_events"])
        self.assertEqual(broker.published, [7, 12])
        # The first LISTEN resyncs every stream already open, since a write
        # committed before it took effect was never announced to this process.
        self.assertEqual(broker.calls, ["all", 7, 12])
        self.assertTrue(conn.closed)
        # A stream that ends counts as a dropped connection: the listener
        # waits out the backoff and connects again.
        self.assertEqual(sleep.calls, [1.0])
        self.assertEqual(connector.attempts, 2)
        self.assertEqual(logs.output, ["INFO:releviz.live:live_listener_connected"])

    async def test_skips_non_integer_payloads(self):
        broker = FakeBroker()
        connector = FakeConnector([FakeAsyncConnection(["7", "seven", "8"])])
        listener, _sleep = self.listener(broker, connector)

        with self.assertLogs("releviz.live", level="WARNING") as logs:
            listener.start()
            await connector.idle.wait()
            await listener.stop()

        self.assertEqual(broker.published, [7, 8])
        self.assertEqual(logs.output, ["WARNING:releviz.live:live_listener_ignored_payload"])

    async def test_reconnects_with_backoff_and_resyncs_after_recovery(self):
        broker = FakeBroker()
        dropped = FakeAsyncConnection(["3", ConnectionResetError("socket closed")])
        recovered = FakeAsyncConnection(["9"])
        connector = FakeConnector([dropped, OSError("connection refused"), recovered])
        listener, sleep = self.listener(broker, connector)

        with self.assertLogs("releviz.live", level="INFO") as logs:
            listener.start()
            await connector.idle.wait()
            await listener.stop()

        self.assertEqual(broker.published, [3, 9])
        # Each successful LISTEN, the first and the recovered one, resyncs the
        # streams; a failed attempt has nothing new to report.
        self.assertEqual(broker.calls, ["all", 3, "all", 9])
        self.assertTrue(dropped.closed)
        self.assertTrue(recovered.closed)
        self.assertEqual(recovered.executed, ["LISTEN releviz_events"])
        # The backoff doubles across the two failures and starts over once the
        # recovered connection is listening again.
        self.assertEqual(sleep.calls, [1.0, 2.0, 1.0])
        self.assertEqual(
            [record.getMessage() for record in logs.records],
            [
                "live_listener_connected",
                "live_listener_reconnecting",
                "live_listener_reconnecting",
                "live_listener_reconnected",
            ],
        )
        self.assertEqual([record.retry_after for record in logs.records[1:3]], [1.0, 2.0])
        self.assertEqual(
            [record.exc_info[0] for record in logs.records[1:3]],
            [ConnectionResetError, OSError],
        )

    async def test_a_first_connection_that_fails_resyncs_once_listen_succeeds(self):
        broker = FakeBroker()
        refused = FakeAsyncConnection(listen_error=RuntimeError("permission denied"))
        listening = FakeAsyncConnection(["5"])
        connector = FakeConnector([refused, OSError("connection refused"), listening])
        listener, sleep = self.listener(broker, connector)

        with self.assertLogs("releviz.live", level="INFO") as logs:
            listener.start()
            await connector.idle.wait()
            await listener.stop()

        # Streams opened while the first attempts failed have sent ``ready``
        # with nothing listening, so the LISTEN that finally works wakes them
        # all once, before the first notification it delivers.
        self.assertEqual(broker.calls, ["all", 5])
        self.assertEqual(refused.executed, ["LISTEN releviz_events"])
        self.assertTrue(refused.closed)
        self.assertTrue(listening.closed)
        self.assertEqual(sleep.calls, [1.0, 2.0, 1.0])
        # No LISTEN had succeeded before, so the one that does is a first
        # connection rather than a reconnect.
        self.assertEqual(
            [record.getMessage() for record in logs.records],
            [
                "live_listener_reconnecting",
                "live_listener_reconnecting",
                "live_listener_connected",
            ],
        )
        self.assertEqual(
            [record.exc_info[0] for record in logs.records[:2]], [RuntimeError, OSError]
        )

    async def test_backoff_caps_at_max(self):
        broker = FakeBroker()
        connector = FakeConnector([OSError("connection refused")] * 5)
        listener, sleep = self.listener(broker, connector, initial_backoff=0.5, max_backoff=2.0)

        with self.assertLogs("releviz.live", level="WARNING") as logs:
            listener.start()
            await connector.idle.wait()
            await listener.stop()

        self.assertEqual(sleep.calls, [0.5, 1.0, 2.0, 2.0, 2.0])
        self.assertEqual(len(logs.records), 5)
        # No LISTEN ever succeeded, so nothing was published or resynced.
        self.assertEqual(broker.calls, [])

    async def test_stop_cancels_and_closes(self):
        broker = FakeBroker()
        conn = FakeAsyncConnection(["4", HOLD])
        connector = FakeConnector([conn])
        listener, sleep = self.listener(broker, connector)

        listener.start()
        await conn.held.wait()
        self.assertEqual(broker.published, [4])
        self.assertFalse(conn.closed)

        await listener.stop()

        self.assertTrue(conn.closed)
        self.assertEqual(sleep.calls, [])
        self.assertEqual(connector.attempts, 1)
        # Stopping again once the task is gone is harmless.
        await listener.stop()
        await asyncio.sleep(0)
        self.assertEqual(connector.attempts, 1)
