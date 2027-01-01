import io
import uuid
from datetime import timedelta

from django.contrib.admin.models import ADDITION, LogEntry
from django.contrib.contenttypes.models import ContentType
from django.core.management import call_command
from django.test import TestCase
from django.utils import timezone

from apps.authn.models import EmailAuthChallenge, Member
from apps.authn.tests.support.members import create_member
from apps.core.models import AWSCredentialConfig
from apps.mail.models import (
    EmailDeliveryJob,
    EmailDeliveryRequest,
    EmailMessageLog,
    EmailProviderConfig,
)
from apps.scheduling.models import (
    Event,
    EventDeletionRecord,
    EventInvitation,
    Participant,
    RosterImportBatch,
    RosterImportReceipt,
    TemporaryEventSession,
    UserEvent,
)


class PurgeSchedulingDataCommandCase(TestCase):
    def setUp(self):
        self.full_member = create_member("preserved@example.com", "Full", "Member")
        self.full_member.is_staff = True
        self.full_member.save(update_fields=["is_staff", "updated_at"])
        self.temp_member = create_member(
            "temporary@example.com",
            "Temporary",
            "Member",
            access_level=Member.AccessLevel.TEMPORARY,
        )
        self.event = Event.objects.create(
            code="PURGE001",
            name="Purge me",
            organizer=self.full_member,
            status=Event.Status.ACTIVE,
            opened_at=timezone.now(),
        )
        UserEvent.objects.create(
            member=self.full_member,
            event=self.event,
            role="organizer",
        )
        self.participant = Participant.objects.create(
            event=self.event,
            member=self.temp_member,
            participant_name="Temporary Member",
        )
        self.invitation = EventInvitation.objects.create(
            event=self.event,
            email="temporary@example.com",
            member=self.temp_member,
            invited_by=self.full_member,
        )
        TemporaryEventSession.objects.create(
            member=self.temp_member,
            participant=self.participant,
            invitation=self.invitation,
            secret_hash="a" * 64,
            expires_at=timezone.now() + timedelta(hours=1),
        )
        batch = RosterImportBatch.objects.create(
            event=self.event,
            created_by=self.full_member,
            source_type=RosterImportBatch.SourceType.CSV,
            expires_at=timezone.now() + timedelta(hours=1),
        )
        RosterImportReceipt.objects.create(
            event=self.event,
            batch=batch,
            committed_by=self.full_member,
            idempotency_key=uuid.uuid4(),
            request_fingerprint="f" * 64,
            mode=RosterImportReceipt.Mode.MERGE,
            results_revision=1,
        )
        EventDeletionRecord.objects.create(
            event_id=uuid.uuid4(),
            code="DELETED1",
            organizer=self.full_member,
            idempotency_key=uuid.uuid4(),
            request_fingerprint="d" * 64,
            deleted_version=1,
        )
        self.temp_challenge = EmailAuthChallenge.objects.create(
            member=self.temp_member,
            purpose=EmailAuthChallenge.Purpose.TEMP_EVENT_ACCESS,
            target_email="temporary@example.com",
            expires_at=timezone.now() + timedelta(minutes=10),
        )
        self.full_challenge = EmailAuthChallenge.objects.create(
            member=self.full_member,
            purpose=EmailAuthChallenge.Purpose.LOGIN,
            target_email="preserved@example.com",
            expires_at=timezone.now() + timedelta(minutes=10),
        )
        self.job = EmailDeliveryJob.objects.create(
            idempotency_key="purge-scheduling-job",
            message_type=EmailMessageLog.MessageType.INVITATION,
            recipient="temporary@example.com",
            subject="Invitation",
            body="Body",
            message_id="<purge-scheduling-job@example.com>",
            event=self.event,
            member=self.temp_member,
            auth_challenge=self.temp_challenge,
            invitation=self.invitation,
        )
        request = EmailDeliveryRequest.objects.create(
            event=self.event,
            requested_by=self.full_member,
            operation=EmailDeliveryRequest.Operation.INVITATION,
            idempotency_key=uuid.uuid4(),
            request_fingerprint="r" * 64,
            recipient_count=1,
            created_job_count=1,
        )
        request.jobs.add(self.job)
        EmailMessageLog.objects.create(
            message_type=EmailMessageLog.MessageType.INVITATION,
            recipient="temporary@example.com",
            subject="Invitation",
            status=EmailMessageLog.Status.SENT,
            event=self.event,
            invitation=self.invitation,
            delivery_job=self.job,
        )
        self.temp_verification_log = EmailMessageLog.objects.create(
            message_type=EmailMessageLog.MessageType.VERIFICATION,
            recipient="temporary@example.com",
            subject="Temporary verification",
            status=EmailMessageLog.Status.SENT,
        )
        self.unrelated_log = EmailMessageLog.objects.create(
            message_type=EmailMessageLog.MessageType.TEST,
            recipient="preserved@example.com",
            subject="Preserve",
            status=EmailMessageLog.Status.SENT,
        )
        self.aws_config = AWSCredentialConfig.objects.create(name="Preserved AWS")
        self.email_config = EmailProviderConfig.objects.create(
            name="Preserved email",
            from_email="sender@example.com",
        )
        LogEntry.objects.create(
            user_id=self.full_member.pk,
            content_type=ContentType.objects.get_for_model(Event),
            object_id=str(self.event.pk),
            object_repr=str(self.event),
            action_flag=ADDITION,
        )
        LogEntry.objects.create(
            user_id=self.full_member.pk,
            content_type=ContentType.objects.get_for_model(Member),
            object_id=str(self.temp_member.pk),
            object_repr=str(self.temp_member),
            action_flag=ADDITION,
        )

    def execute(self, *, expected=1):
        output = io.StringIO()
        call_command(
            "purge_scheduling_data",
            execute=True,
            confirm="PURGE-SCHEDULING-DATA",
            expected_event_count=expected,
            stdout=output,
        )
        return output.getvalue()
