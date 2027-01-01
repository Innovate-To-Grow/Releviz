"""Job handlers and the delivery outcomes understood by the worker."""


class TransientJobError(RuntimeError):
    """A known temporary failure that is safe to retry."""


class PermanentJobError(RuntimeError):
    """A definitive failure that must not be retried automatically."""


class UncertainJobError(RuntimeError):
    """A provider call may have succeeded and must be reviewed manually."""


class JobClaimLost(RuntimeError):
    """The worker no longer owns a job and must not call an external provider."""


def _provider_job_error(exc):
    from apps.core.services.aws.provider_outcomes import (
        PROVIDER_OUTCOME_PERMANENT,
        PROVIDER_OUTCOME_TRANSIENT,
    )

    if exc.outcome == PROVIDER_OUTCOME_TRANSIENT:
        return TransientJobError(str(exc))
    if exc.outcome == PROVIDER_OUTCOME_PERMANENT:
        return PermanentJobError(str(exc))
    return UncertainJobError(str(exc))


def send_notification_email_job(job) -> None:
    from apps.authn.services.email.send_email import send_notification_email
    from apps.core.services.aws.provider_outcomes import ProviderDeliveryError

    def begin_provider_call():
        if not job.begin_provider_call():
            raise JobClaimLost("Background job claim was lost before SES invocation.")

    try:
        sent = send_notification_email(
            **job.payload,
            before_provider_call=begin_provider_call,
            raise_provider_errors=True,
        )
    except ProviderDeliveryError as exc:
        raise _provider_job_error(exc) from exc
    if not sent:
        raise RuntimeError("SES did not confirm notification delivery.")
