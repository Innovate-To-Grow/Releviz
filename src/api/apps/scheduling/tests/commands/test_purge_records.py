from django.contrib.admin.models import LogEntry

from apps.authn.models import ContactEmail, EmailAuthChallenge, Member
from apps.core.models import AWSCredentialConfig, SiteMaintenanceControl
from apps.mail.models import (
    EmailDeliveryJob,
    EmailDeliveryRequest,
    EmailMessageLog,
    EmailProviderConfig,
)
from apps.scheduling.models import (
    Event,
    EventDeletionRecord,
    RosterImportReceipt,
    TemporaryEventSession,
)
from apps.scheduling.tests.commands.purge_fixtures import PurgeSchedulingDataCommandCase


class PurgeRecordsTests(PurgeSchedulingDataCommandCase):
    def test_execution_clears_scheduling_and_temporary_members_only(self):
        SiteMaintenanceControl.objects.create(is_maintenance=True)
        output = self.execute()
        self.assertIn('"dryRun": false', output)

        self.assertFalse(Event.objects.exists())
        self.assertFalse(EventDeletionRecord.objects.exists())
        self.assertFalse(RosterImportReceipt.objects.exists())
        self.assertFalse(TemporaryEventSession.objects.exists())
        self.assertFalse(EmailDeliveryRequest.objects.exists())
        self.assertFalse(EmailDeliveryJob.objects.exists())
        self.assertFalse(
            EmailMessageLog.objects.filter(
                message_type=EmailMessageLog.MessageType.INVITATION
            ).exists()
        )
        self.assertFalse(EmailMessageLog.objects.filter(pk=self.temp_verification_log.pk).exists())
        self.assertFalse(Member.objects.filter(pk=self.temp_member.pk).exists())
        self.assertFalse(ContactEmail.objects.filter(member_id=self.temp_member.pk).exists())
        self.assertFalse(EmailAuthChallenge.objects.filter(pk=self.temp_challenge.pk).exists())

        self.assertTrue(Member.objects.filter(pk=self.full_member.pk).exists())
        self.assertTrue(ContactEmail.objects.filter(member_id=self.full_member.pk).exists())
        self.assertTrue(EmailAuthChallenge.objects.filter(pk=self.full_challenge.pk).exists())
        self.assertTrue(EmailMessageLog.objects.filter(pk=self.unrelated_log.pk).exists())
        self.assertTrue(AWSCredentialConfig.objects.filter(pk=self.aws_config.pk).exists())
        self.assertTrue(EmailProviderConfig.objects.filter(pk=self.email_config.pk).exists())
        self.assertFalse(LogEntry.objects.filter(content_type__app_label="scheduling").exists())
        self.assertFalse(
            LogEntry.objects.filter(
                content_type__app_label="authn",
                content_type__model="member",
                object_id=str(self.temp_member.pk),
            ).exists()
        )
