from apps.scheduling.models import EventInvitation, FinalMeeting
from apps.scheduling.tests.finalization_api.fixtures import FinalizationApiCase


class DetailsTests(FinalizationApiCase):
    def test_finalization_detail_and_calendar_authorization(self):
        self.authenticate(self.organizer)
        for path in (
            "/events/finalization",
            "/events/finalization/calendar",
        ):
            self.assertEqual(self.client.get(path).status_code, 400)
            self.assertEqual(self.client.get(f"{path}?code=NOPE").status_code, 404)
        self.assertEqual(
            self.client.get(f"/events/finalization?code={self.event.code}").status_code,
            404,
        )
        self.assertEqual(
            self.client.get(f"/events/finalization/calendar?code={self.event.code}").status_code,
            404,
        )

        self.confirm()
        details = self.client.get(f"/events/finalization?code={self.event.code}")
        self.assertEqual(details.status_code, 200)
        self.assertIn("attendance", details.data["finalMeeting"])
        calendar = self.client.get(f"/events/finalization/calendar?code={self.event.code}")
        self.assertEqual(calendar.status_code, 200)
        self.assertEqual(calendar["Cache-Control"], "private, no-store")
        self.assertIn("text/calendar", calendar["Content-Type"])
        self.assertIn("BEGIN:VCALENDAR", calendar.content.decode())

        self.authenticate(self.other)
        self.assertEqual(
            self.client.get(f"/events/finalization?code={self.event.code}").status_code,
            403,
        )
        self.assertEqual(
            self.client.get(f"/events/finalization/calendar?code={self.event.code}").status_code,
            403,
        )
        EventInvitation.objects.create(
            event=self.event,
            email=self.other.email,
            invited_by=self.organizer,
        )
        invited_calendar = self.client.get(f"/events/finalization/calendar?code={self.event.code}")
        self.assertEqual(invited_calendar.status_code, 200)

        FinalMeeting.objects.filter(event=self.event).update(active=False)
        self.assertEqual(
            self.client.get(f"/events/finalization/calendar?code={self.event.code}").status_code,
            404,
        )

    def test_event_creation_timezone_validation_and_preview_finalized_state(self):
        self.authenticate(self.organizer)
        invalid = self.client.post(
            "/events",
            {"name": "Invalid zone", "timezone": "Moon/Base"},
            format="json",
        )
        self.assertEqual(invalid.status_code, 400)
        created = self.client.post(
            "/events",
            {"name": "Paris", "timezone": "Europe/Paris"},
            format="json",
        )
        self.assertEqual(created.status_code, 201)
        self.assertEqual(created.data["event"]["timezone"], "Europe/Paris")

        self.confirm()
        preview = self.client.post(
            f"/events/finalization/preview?code={self.event.code}",
            self.payload,
            format="json",
        )
        self.assertEqual(preview.status_code, 409)
