from django.apps import apps as django_apps
from django.core.management.base import CommandError
from django.db.models import Q

from apps.authn.models import ContactEmail, EmailAuthChallenge, Member
from apps.core.models import AWSCredentialConfig
from apps.mail.models import (
    EmailDeliveryJob,
    EmailDeliveryRequest,
    EmailMessageLog,
    EmailProviderConfig,
)
from apps.scheduling.models import Event

SCHEDULING_MESSAGE_TYPES = (
    EmailMessageLog.MessageType.INVITATION,
    EmailMessageLog.MessageType.REMINDER,
    EmailMessageLog.MessageType.FINAL_CONFIRMATION,
    EmailMessageLog.MessageType.FINAL_CANCELLATION,
)


def _scheduling_models():
    return tuple(django_apps.get_app_config("scheduling").get_models())


def _counts(database):
    temporary_member_ids = Member.objects.using(database).filter(
        access_level=Member.AccessLevel.TEMPORARY
    )
    temporary_member_emails = set(
        ContactEmail.objects.using(database)
        .filter(member_id__in=temporary_member_ids)
        .values_list("email_address", flat=True)
    )
    temporary_member_emails.update(
        temporary_member_ids.exclude(email="").values_list("email", flat=True)
    )
    return {
        "events": Event.objects.using(database).count(),
        "schedulingRows": sum(
            model.objects.using(database).count() for model in _scheduling_models()
        ),
        "temporaryMembers": Member.objects.using(database)
        .filter(access_level=Member.AccessLevel.TEMPORARY)
        .count(),
        "schedulingDeliveryJobs": EmailDeliveryJob.objects.using(database)
        .filter(message_type__in=SCHEDULING_MESSAGE_TYPES)
        .count(),
        "schedulingMessageLogs": EmailMessageLog.objects.using(database)
        .filter(message_type__in=SCHEDULING_MESSAGE_TYPES)
        .count(),
        "temporaryMemberMessageLogs": EmailMessageLog.objects.using(database)
        .filter(recipient__in=temporary_member_emails)
        .count(),
        "temporaryAccessChallenges": EmailAuthChallenge.objects.using(database)
        .filter(purpose=EmailAuthChallenge.Purpose.TEMP_EVENT_ACCESS)
        .count(),
    }


def verify_purge(
    database,
    *,
    event_ids,
    invitation_ids,
    job_ids,
    temporary_member_emails,
    temporary_member_ids,
    full_member_ids,
    aws_config_ids,
    email_config_ids,
):
    remaining = {
        model._meta.label: model.objects.using(database).count()
        for model in _scheduling_models()
        if model.objects.using(database).exists()
    }
    if remaining:
        raise CommandError(f"Scheduling rows remain after purge: {remaining}")
    if EmailDeliveryRequest.objects.using(database).exists():
        raise CommandError("Scheduling email delivery requests remain after purge")
    if (
        EmailDeliveryJob.objects.using(database)
        .filter(
            Q(message_type__in=SCHEDULING_MESSAGE_TYPES)
            | Q(event_id__in=event_ids)
            | Q(member_id__in=temporary_member_ids)
        )
        .exists()
    ):
        raise CommandError("Targeted email delivery jobs remain after purge")
    if (
        EmailMessageLog.objects.using(database)
        .filter(
            Q(message_type__in=SCHEDULING_MESSAGE_TYPES)
            | Q(event_id__in=event_ids)
            | Q(invitation_id__in=invitation_ids)
            | Q(delivery_job_id__in=job_ids)
            | Q(recipient__in=temporary_member_emails)
        )
        .exists()
    ):
        raise CommandError("Scheduling email logs remain after purge")
    if (
        EmailAuthChallenge.objects.using(database)
        .filter(
            Q(purpose=EmailAuthChallenge.Purpose.TEMP_EVENT_ACCESS)
            | Q(member_id__in=temporary_member_ids)
        )
        .exists()
    ):
        raise CommandError("Temporary access challenges remain after purge")
    if Member.objects.using(database).filter(access_level=Member.AccessLevel.TEMPORARY).exists():
        raise CommandError("Temporary members remain after purge")

    preserved_full_member_ids = set(
        Member.objects.using(database)
        .exclude(access_level=Member.AccessLevel.TEMPORARY)
        .values_list("pk", flat=True)
    )
    preserved_aws_config_ids = set(
        AWSCredentialConfig.objects.using(database).values_list("pk", flat=True)
    )
    preserved_email_config_ids = set(
        EmailProviderConfig.objects.using(database).values_list("pk", flat=True)
    )
    if preserved_full_member_ids != full_member_ids:
        raise CommandError("Full member records changed during Scheduling purge")
    if preserved_aws_config_ids != aws_config_ids:
        raise CommandError("AWS credential configuration changed during Scheduling purge")
    if preserved_email_config_ids != email_config_ids:
        raise CommandError("Email provider configuration changed during Scheduling purge")
