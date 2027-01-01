from datetime import timedelta

from django.test import override_settings
from django.utils import timezone
from rest_framework.test import APIClient

from apps.mail.models import EmailDeliveryJob
from apps.mail.services import dispatch_email_job
from apps.scheduling.models import Event, Participant, TemporaryEventSession
from apps.scheduling.services.results.recompute import recompute_event_results
from apps.scheduling.tests.temporary_access_session.fixtures import TemporaryParticipantAccessCase


class EditingTests(TemporaryParticipantAccessCase):
    @override_settings(TEMP_EVENT_COOKIE_SECURE=True)
    def test_scoped_temp_session_edits_the_shared_participant_with_version_conflicts(self):
        created = self.create_managed()
        participant_id = created.data["participant"]["id"]
        dispatch_email_job(EmailDeliveryJob.objects.get(recipient="managed@example.com").pk)
        temp_client, verified = self.open_temp_session()
        self.assertEqual(verified.data["participant"]["id"], participant_id)
        self.assertEqual(verified.data["email"], "managed@example.com")
        cookie = verified.cookies["releviz_temp_event"]
        self.assertTrue(cookie["httponly"])
        self.assertTrue(cookie["secure"])
        self.assertEqual(cookie["samesite"], "Lax")
        self.assertEqual(cookie["path"], "/events/temp-access/")
        session_record = TemporaryEventSession.objects.get()
        raw_secret = cookie.value.split(".", 1)[1]
        self.assertNotEqual(session_record.secret_hash, raw_secret)
        self.assertGreater(session_record.expires_at, timezone.now() + timedelta(days=6))

        session = temp_client.get(f"/events/temp-access/session?code={self.event.code}")
        self.assertEqual(session.status_code, 200)
        self.assertEqual(session.data["participant"]["id"], participant_id)
        self.assertEqual(temp_client.get("/dashboard/events").status_code, 401)
        self.assertEqual(
            temp_client.post("/events", {"name": "Forbidden"}, format="json").status_code,
            401,
        )

        organizer_update = self.organizer_client.put(
            (f"/events/participants/update?code={self.event.code}&participantId={participant_id}"),
            {
                "name": "Organizer edited",
                "availabilityInperson": [1, 0],
                "availabilityVirtual": [0, 1],
                "submitted": 0,
                "expectedVersion": verified.data["participant"]["version"],
            },
            format="json",
        )
        self.assertEqual(organizer_update.status_code, 200, organizer_update.data)

        conflict = temp_client.put(
            f"/events/temp-access/participant?code={self.event.code}",
            {
                "availabilityInperson": [1, 1],
                "submitted": 1,
                "expectedVersion": verified.data["participant"]["version"],
            },
            format="json",
            HTTP_ORIGIN="http://testserver",
        )
        self.assertEqual(conflict.status_code, 409)
        self.assertEqual(
            conflict.data["participant"]["version"],
            organizer_update.data["participant"]["version"],
        )

        rejected_origin = temp_client.put(
            f"/events/temp-access/participant?code={self.event.code}",
            {
                "availabilityInperson": [1, 1],
                "submitted": 1,
                "expectedVersion": conflict.data["participant"]["version"],
            },
            format="json",
            HTTP_ORIGIN="https://evil.example",
        )
        self.assertEqual(rejected_origin.status_code, 403)

        updated = temp_client.put(
            f"/events/temp-access/participant?code={self.event.code}",
            {
                "availabilityInperson": [1, 1],
                "availabilityVirtual": [1, 0],
                "submitted": 1,
                "expectedVersion": conflict.data["participant"]["version"],
            },
            format="json",
            HTTP_ORIGIN="http://testserver",
        )
        self.assertEqual(updated.status_code, 200, updated.data)
        self.assertEqual(updated.data["participant"]["submitted"], 1)
        self.assertEqual(Participant.objects.filter(event=self.event).count(), 1)

        self.event.status = Event.Status.CLOSED
        self.event.save(update_fields=["status", "updated_at"])
        locked = temp_client.put(
            f"/events/temp-access/participant?code={self.event.code}",
            {
                "availabilityInperson": [0, 0],
                "submitted": 0,
                "expectedVersion": updated.data["participant"]["version"],
            },
            format="json",
            HTTP_ORIGIN="http://testserver",
        )
        self.assertEqual(locked.status_code, 409)
        self.event.status = Event.Status.ACTIVE
        self.event.save(update_fields=["status", "updated_at"])

        recompute_event_results(self.event.pk)
        restored = temp_client.get(f"/events/temp-access/session?code={self.event.code}")
        # Even on a "realtime" event a temporary participant never receives
        # group availability.
        self.assertFalse(restored.data["canViewResults"])
        self.assertNotIn("results", restored.data)
        self.assertNotIn("resultSnapshot", restored.data)

        another = Event.objects.create(
            code="FOREIGN1",
            name="Foreign event",
            organizer=self.organizer,
        )
        foreign_client = APIClient()
        foreign_client.cookies["releviz_temp_event"] = temp_client.cookies[
            "releviz_temp_event"
        ].value
        cross_event = foreign_client.get(f"/events/temp-access/session?code={another.code}")
        self.assertEqual(cross_event.status_code, 401)

        logged_out = temp_client.post(
            "/events/temp-access/logout",
            {},
            format="json",
            HTTP_ORIGIN="http://testserver",
        )
        self.assertEqual(logged_out.status_code, 204)
        session_record.refresh_from_db()
        self.assertIsNotNone(session_record.revoked_at)
        self.assertEqual(
            temp_client.get(f"/events/temp-access/session?code={self.event.code}").status_code,
            401,
        )
