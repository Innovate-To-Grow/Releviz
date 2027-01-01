from __future__ import annotations

import time
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from threading import Lock

from django.db import close_old_connections
from django.db.models import Q
from django.utils import timezone

from apps.mail.models import EmailDeliveryJob
from apps.mail.services.dispatch import dispatch_email_job
from apps.mail.services.log import logger


class _DispatchRateLimiter:
    def __init__(self, rate_per_second: float | None):
        self.interval = 1 / rate_per_second if rate_per_second else 0.0
        self.next_start = 0.0
        self.lock = Lock()

    def wait(self, stop_event=None) -> bool:
        if not self.interval:
            return not (stop_event is not None and stop_event.is_set())
        with self.lock:
            current = time.monotonic()
            scheduled = max(current, self.next_start)
            self.next_start = scheduled + self.interval
        delay = max(0.0, scheduled - current)
        if stop_event is not None:
            return not stop_event.wait(delay)
        if delay:
            time.sleep(delay)
        return True


def _dispatch_email_worker(
    job_id,
    *,
    now,
    limiter,
    stop_event=None,
    manage_connections: bool = True,
) -> dict:
    if not limiter.wait(stop_event):
        return {"attempted": False, "status": "stopped"}
    if manage_connections:
        close_old_connections()
    try:
        try:
            return dispatch_email_job(job_id, now=now)
        except Exception:  # noqa: BLE001 - one poisoned job must not stop the worker
            logger.exception(
                "email_delivery_job_unhandled",
                extra={"delivery_job_id": str(job_id)},
            )
            return {"attempted": False, "status": "error"}
    finally:
        if manage_connections:
            close_old_connections()


def dispatch_due_email_jobs(
    *,
    limit: int = 100,
    now=None,
    concurrency: int = 1,
    rate_limit_per_second: float | None = None,
    stop_event=None,
) -> dict:
    if concurrency < 1:
        raise ValueError("concurrency must be at least 1")
    if rate_limit_per_second is not None and rate_limit_per_second <= 0:
        raise ValueError("rate_limit_per_second must be positive")
    current_time = now or timezone.now()
    stale_before = current_time - timedelta(minutes=15)
    job_ids = list(
        EmailDeliveryJob.objects.filter(
            Q(
                status__in=[
                    EmailDeliveryJob.Status.PENDING,
                    EmailDeliveryJob.Status.RETRY,
                ],
                next_attempt_at__lte=current_time,
            )
            | Q(
                status=EmailDeliveryJob.Status.PROCESSING,
                locked_at__lte=stale_before,
            )
            | Q(
                status=EmailDeliveryJob.Status.PROCESSING,
                locked_at__isnull=True,
            )
        )
        .order_by("next_attempt_at", "created_at")
        .values_list("pk", flat=True)[:limit]
    )
    summary = {
        "attempted": 0,
        "sent": 0,
        "retry": 0,
        "permanentFailure": 0,
        "uncertain": 0,
        "canceled": 0,
    }
    limiter = _DispatchRateLimiter(rate_limit_per_second)
    if concurrency == 1:
        results = (
            _dispatch_email_worker(
                job_id,
                now=now,
                limiter=limiter,
                stop_event=stop_event,
                manage_connections=False,
            )
            for job_id in job_ids
        )
    else:
        executor = ThreadPoolExecutor(max_workers=concurrency, thread_name_prefix="email-job")
        results = executor.map(
            lambda job_id: _dispatch_email_worker(
                job_id,
                now=now,
                limiter=limiter,
                stop_event=stop_event,
            ),
            job_ids,
        )
    try:
        for result in results:
            if result["status"] == EmailDeliveryJob.Status.CANCELED:
                summary["canceled"] += 1
            elif result["status"] == EmailDeliveryJob.Status.UNCERTAIN:
                summary["uncertain"] += 1
            if not result["attempted"]:
                continue
            summary["attempted"] += 1
            if result["status"] == EmailDeliveryJob.Status.SENT:
                summary["sent"] += 1
            elif result["status"] == EmailDeliveryJob.Status.RETRY:
                summary["retry"] += 1
            elif result["status"] == EmailDeliveryJob.Status.PERMANENT_FAILURE:
                summary["permanentFailure"] += 1
    finally:
        if concurrency > 1:
            executor.shutdown(wait=True, cancel_futures=True)
    return summary
