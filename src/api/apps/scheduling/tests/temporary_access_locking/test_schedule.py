from unittest import skipUnless

from django.conf import settings
from django.db import connection
from rest_framework.test import APIClient

from apps.scheduling.models import ScheduleEditRecord
from apps.scheduling.tests.temporary_access_locking.fixtures import TemporaryScheduleLockOrderCase


@skipUnless(connection.vendor == "postgresql", "PostgreSQL row-lock behavior")
class ScheduleTests(TemporaryScheduleLockOrderCase):
    def test_organizer_schedule_update_does_not_lock_member_row(self):
        def update_schedule():
            client = APIClient()
            client.force_authenticate(user=self.organizer)
            return client.put(
                (
                    f"/events/participants/update?code={self.event.code}"
                    f"&participantId={self.temporary.pk}"
                ),
                {
                    "availabilityInperson": [1, 0],
                    "submitted": 0,
                    "expectedVersion": self.participant.version,
                },
                format="json",
            )

        response = self.run_while_member_row_is_locked(update_schedule)

        self.assertEqual(response.status_code, 200, response.data)
        self.participant.refresh_from_db()
        self.assertEqual(self.participant.availability_inperson, [1, 0])

    def test_temporary_schedule_update_does_not_lock_member_row(self):
        def update_schedule():
            client = APIClient()
            client.cookies[settings.TEMP_EVENT_COOKIE_NAME] = f"{self.session.pk}.{self.secret}"
            return client.put(
                f"/events/temp-access/participant?code={self.event.code}",
                {
                    "availabilityVirtual": [1, 0],
                    "expectedVersion": self.participant.version,
                },
                format="json",
                HTTP_ORIGIN="http://testserver",
            )

        response = self.run_while_member_row_is_locked(update_schedule)

        self.assertEqual(response.status_code, 200, response.data)
        self.participant.refresh_from_db()
        self.assertEqual(self.participant.availability_virtual, [1, 0])
        edit = ScheduleEditRecord.objects.get(participant=self.participant)
        self.assertIsNone(edit.actor)
        self.assertEqual(edit.actor_identifier, self.temporary.pk)
