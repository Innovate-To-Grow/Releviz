from django.apps import apps as django_apps
from django.contrib.admin.models import LogEntry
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
from apps.scheduling.management.maintenance.audit import SCHEDULING_MESSAGE_TYPES, verify_purge
from apps.scheduling.models import Event, EventDeletionRecord, RosterImportReceipt


def purge_locked_records(database, event_ids):
    """Remove only scheduling data after the command checks maintenance mode and locks events."""
    full_member_ids = set(
        Member.objects.using(database)
        .exclude(access_level=Member.AccessLevel.TEMPORARY)
        .values_list("pk", flat=True)
    )
    aws_config_ids = set(AWSCredentialConfig.objects.using(database).values_list("pk", flat=True))
    email_config_ids = set(EmailProviderConfig.objects.using(database).values_list("pk", flat=True))
    temporary_member_ids = list(
        Member.objects.using(database)
        .select_for_update()
        .filter(access_level=Member.AccessLevel.TEMPORARY)
        .order_by("pk")
        .values_list("pk", flat=True)
    )
    temporary_member_emails = set(
        ContactEmail.objects.using(database)
        .filter(member_id__in=temporary_member_ids)
        .values_list("email_address", flat=True)
    )
    temporary_member_emails.update(
        Member.objects.using(database)
        .filter(pk__in=temporary_member_ids)
        .exclude(email="")
        .values_list("email", flat=True)
    )
    if (
        Member.objects.using(database)
        .filter(Q(pk__in=temporary_member_ids) & (Q(is_staff=True) | Q(is_superuser=True)))
        .exists()
    ):
        raise CommandError(
            "Refusing to purge a temporary member with staff or superuser privileges"
        )
    invitation_ids = list(
        django_apps.get_model("scheduling", "EventInvitation")
        .objects.using(database)
        .filter(event_id__in=event_ids)
        .values_list("pk", flat=True)
    )
    challenge_ids = list(
        EmailAuthChallenge.objects.using(database)
        .select_for_update()
        .filter(
            Q(purpose=EmailAuthChallenge.Purpose.TEMP_EVENT_ACCESS)
            | Q(member_id__in=temporary_member_ids)
        )
        .order_by("pk")
        .values_list("pk", flat=True)
    )
    target_jobs = EmailDeliveryJob.objects.using(database).filter(
        Q(event_id__in=event_ids)
        | Q(message_type__in=SCHEDULING_MESSAGE_TYPES)
        | Q(auth_challenge_id__in=challenge_ids)
        | Q(member_id__in=temporary_member_ids)
    )
    job_ids = list(target_jobs.select_for_update().order_by("pk").values_list("pk", flat=True))
    if target_jobs.filter(status=EmailDeliveryJob.Status.PROCESSING).exists():
        raise CommandError("Refusing to purge while a targeted email delivery job is processing")

    EmailMessageLog.objects.using(database).filter(
        Q(event_id__in=event_ids)
        | Q(invitation_id__in=invitation_ids)
        | Q(delivery_job_id__in=job_ids)
        | Q(message_type__in=SCHEDULING_MESSAGE_TYPES)
        | Q(recipient__in=temporary_member_emails)
    ).delete()
    EmailDeliveryRequest.objects.using(database).filter(event_id__in=event_ids).delete()
    EmailDeliveryJob.objects.using(database).filter(pk__in=job_ids).delete()
    EmailAuthChallenge.objects.using(database).filter(pk__in=challenge_ids).delete()

    # Receipt.batch is RESTRICT; deleting receipts first keeps the purge order explicit.
    RosterImportReceipt.objects.using(database).all().delete()
    LogEntry.objects.using(database).filter(
        Q(content_type__app_label="scheduling")
        | Q(
            content_type__app_label="authn",
            content_type__model="member",
            object_id__in=[str(member_id) for member_id in temporary_member_ids],
        )
    ).delete()
    EventDeletionRecord.objects.using(database).all().delete()
    Event.objects.using(database).all().delete()
    Member.objects.using(database).filter(pk__in=temporary_member_ids).delete()

    verify_purge(
        database,
        event_ids=event_ids,
        invitation_ids=invitation_ids,
        job_ids=job_ids,
        temporary_member_emails=temporary_member_emails,
        temporary_member_ids=temporary_member_ids,
        full_member_ids=full_member_ids,
        aws_config_ids=aws_config_ids,
        email_config_ids=email_config_ids,
    )
