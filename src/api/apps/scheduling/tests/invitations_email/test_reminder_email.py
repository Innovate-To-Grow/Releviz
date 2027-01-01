from datetime import timedelta

from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from apps.authn.models import ContactEmail
from apps.authn.tests.support.members import create_member, token_for
from apps.mail.models import EmailDeliveryJob, EmailDeliveryRequest
from apps.scheduling.models import Event, EventInvitation, Participant
from apps.scheduling.services.invitations import enqueue_reminder_job
from apps.scheduling.tests.invitations_email.fixtures import FRONTEND, SENDER, without_token


@override_settings(FRONTEND_URL=FRONTEND, DEFAULT_FROM_EMAIL=SENDER)
class ReminderEmailPreviewTests(TestCase):
    maxDiff = None

    def setUp(self):
        self.organizer = create_member("reminder-email-owner@example.com", "Olive", "Owner")
        self.event = Event.objects.create(
            code="REMEMAIL",
            name="Reminder day",
            organizer=self.organizer,
            status=Event.Status.ACTIVE,
            days=[1],
            start_minutes=9 * 60,
            end_minutes=10 * 60,
            response_deadline=timezone.now() + timedelta(days=2),
        )
        self.client = APIClient()
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token_for(self.organizer)}")
        # Bea answers through a temporary account on the roster; Abe was
        # invited by address only. Candidates go out in address order.
        bea_member = create_member(
            "bea@example.com", "Bea", "Temp", access_level="temporary", contact_verified=False
        )
        Participant.objects.create(
            event=self.event,
            member=bea_member,
            participant_name="Bea Roster",
            availability_inperson=[0, 0],
            availability_virtual=[0, 0],
        )
        self.bea = self.invite("bea@example.com", member=bea_member)
        self.abe = self.invite("abe@example.com")
        self.invite("aaron@example.com", status=EventInvitation.Status.SUBMITTED)
        self.invite("adam@example.com", sent=False)

    def invite(self, email, *, member=None, sent=True, status=EventInvitation.Status.INVITED):
        return EventInvitation.objects.create(
            event=self.event,
            email=email,
            member=member,
            invited_by=self.organizer,
            first_sent_at=timezone.now() if sent else None,
            status=status,
            custom_message="See you there",
        )

    def preview(self):
        response = self.client.post(
            f"/events/reminders?code={self.event.code}", {"preview": True}, format="json"
        )
        self.assertEqual(response.status_code, 200, response.data)
        self.assertIn("no-store", response["Cache-Control"])
        return response.data

    def test_preview_shows_the_next_reminder_to_go_out(self):
        before = (EmailDeliveryJob.objects.count(), EmailDeliveryRequest.objects.count())
        preview = self.preview()
        self.assertEqual(
            (EmailDeliveryJob.objects.count(), EmailDeliveryRequest.objects.count()), before
        )
        self.assertEqual(preview["wouldEnqueue"], 2)
        # Abe was invited by address alone, so there is no roster name to show.
        self.assertEqual(preview["sample"], {"name": "", "email": "abe@example.com"})
        email = preview["email"]
        self.assertEqual(email["to"], "abe@example.com")
        self.assertEqual(email["subject"], "Reminder: share your availability for Reminder day")
        self.assertTrue(email["text"].startswith("Reminder:\n\n"))
        self.assertIn(f"{FRONTEND}/event?code=REMEMAIL&invitation=preview", email["text"])
        self.assertIn("Message from organizer:\nSee you there", email["text"])
        self.assertIn("Availability reminder", email["html"])
        self.assertNotIn(str(self.abe.access_token), email["text"] + email["html"])

        job, _created = enqueue_reminder_job(self.abe)
        self.assertEqual(email["text"], without_token(job.body, self.abe))
        self.assertEqual(email["html"], without_token(job.html_body, self.abe))
        self.assertEqual(email["subject"], job.subject)

        # Abe has had this cycle's reminder, so Bea's is the next one out, in
        # the temporary-access variant under her roster name.
        reminded = self.preview()
        self.assertEqual(reminded["wouldEnqueue"], 1)
        self.assertEqual(reminded["sample"], {"name": "Bea Roster", "email": "bea@example.com"})
        self.assertEqual(reminded["email"]["to"], "Bea Roster <bea@example.com>")
        self.assertIn(
            f"{FRONTEND}/temp-access?code=REMEMAIL&invitation=preview",
            reminded["email"]["text"],
        )
        self.assertIn("please do not forward it", reminded["email"]["text"])

        # With everyone reminded the preview still shows what a run would send.
        enqueue_reminder_job(self.bea)
        everyone = self.preview()
        self.assertEqual(everyone["wouldEnqueue"], 0)
        self.assertEqual(everyone["sample"]["email"], "abe@example.com")

        EventInvitation.objects.filter(event=self.event).update(
            status=EventInvitation.Status.SUBMITTED
        )
        nobody = self.preview()
        self.assertEqual(nobody["eligible"], 0)
        self.assertIsNone(nobody["email"])
        self.assertIsNone(nobody["sample"])

    def test_a_deleted_contact_does_not_hide_the_roster_name(self):
        ContactEmail.objects.filter(email_address="bea@example.com").delete()
        EventInvitation.objects.filter(pk=self.abe.pk).update(
            status=EventInvitation.Status.SUBMITTED
        )
        preview = self.preview()
        self.assertEqual(preview["sample"], {"name": "Bea Roster", "email": "bea@example.com"})
