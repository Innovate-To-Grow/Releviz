import threading
from unittest import skipUnless

from django.db import close_old_connections, connection
from django.test import TransactionTestCase
from django.utils import timezone

from apps.core.services.background_jobs import reserve_delivery_slot


@skipUnless(connection.vendor == "postgresql", "PostgreSQL row locking required")
class DeliveryRateLimitConcurrencyTests(TransactionTestCase):
    def test_workers_reserve_distinct_global_slots(self):
        reservation_time = timezone.now()
        barrier = threading.Barrier(2)
        delays = []
        errors = []

        def reserve():
            close_old_connections()
            try:
                barrier.wait(timeout=5)
                delays.append(
                    reserve_delivery_slot(
                        "ses-concurrent",
                        10,
                        now=reservation_time,
                    )
                )
            except Exception as exc:  # noqa: BLE001 - surfaced in the test thread.
                errors.append(exc)
            finally:
                close_old_connections()

        threads = [threading.Thread(target=reserve) for _index in range(2)]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join(timeout=10)

        self.assertFalse(any(thread.is_alive() for thread in threads))
        self.assertEqual(errors, [])
        self.assertEqual(len(delays), 2)
        self.assertAlmostEqual(min(delays), 0, places=3)
        self.assertAlmostEqual(max(delays), 0.1, places=3)
