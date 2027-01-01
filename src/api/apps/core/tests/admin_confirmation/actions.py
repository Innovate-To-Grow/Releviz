"""Integration tests for typed confirmation on current admin bulk actions."""

from apps.core.models import BackgroundJob
from apps.core.services.background_jobs import enqueue_job

JOB_ACTION_SESSION_KEY = "_admin_pending_action_core_backgroundjob"


INVITATION_ACTION_SESSION_KEY = "_admin_pending_action_authn_admininvitation"


def _failed_job(key: str) -> BackgroundJob:
    job, _created = enqueue_job(kind="test.echo", dedupe_key=key, payload={})
    BackgroundJob.objects.filter(pk=job.pk).update(status=BackgroundJob.Status.FAILED)
    job.refresh_from_db()
    return job


def _confirm_data(client, session_key, confirmation_word, *, token=None):
    return {
        "confirmation_word": confirmation_word,
        "token": token or client.session[session_key]["token"],
    }
