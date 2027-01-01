import uuid
from datetime import timedelta

from django.utils import timezone

from apps.scheduling.models import Event
from apps.scheduling.tests.roster_requests.fixtures import RosterImportDatabaseEdgeCase


class ImportsTests(RosterImportDatabaseEdgeCase):
    def test_import_endpoints_cover_errors_pagination_and_committed_cancel(self):
        self.assertEqual(
            self.client.post("/events/roster-imports", {}, format="json").status_code, 400
        )
        self.assertEqual(
            self.client.post("/events/roster-imports?code=MISSING", {}, format="json").status_code,
            404,
        )
        self.event.status = Event.Status.ARCHIVED
        self.event.save(update_fields=["status", "updated_at"])
        blocked = self.client.post(
            f"/events/roster-imports?code={self.event.code}",
            {"sourceType": "paste", "pastedText": "name,email\nA,a2@example.com"},
            format="json",
        )
        self.assertEqual(blocked.status_code, 409)
        self.event.status = Event.Status.ACTIVE
        self.event.save(update_fields=["status", "updated_at"])

        missing_id = 9_999_999
        self.assertEqual(
            self.client.put(
                f"/events/roster-imports/{missing_id}?code={self.event.code}", {}, format="json"
            ).status_code,
            404,
        )
        self.assertEqual(
            self.client.delete(
                f"/events/roster-imports/{missing_id}?code={self.event.code}"
            ).status_code,
            404,
        )
        self.assertEqual(
            self.client.get(
                f"/events/roster-imports/{missing_id}/rows?code={self.event.code}"
            ).status_code,
            404,
        )

        batch = self.preview("name,email\nA,a3@example.com\nB,b3@example.com")
        expired_batch = self.preview("name,email\nExpired,expired-delete@example.com")
        expired_batch.expires_at = timezone.now() - timedelta(seconds=1)
        expired_batch.save(update_fields=["expires_at", "updated_at"])
        expired_delete = self.client.delete(
            f"/events/roster-imports/{expired_batch.pk}?code={self.event.code}"
        )
        self.assertEqual(expired_delete.status_code, 410)
        invalid_update = self.client.put(
            f"/events/roster-imports/{batch.pk}?code={self.event.code}",
            {"headerRow": 0},
            format="json",
        )
        self.assertEqual(invalid_update.status_code, 400)
        invalid_page = self.client.get(
            f"/events/roster-imports/{batch.pk}/rows?code={self.event.code}&page=bad"
        )
        self.assertEqual(invalid_page.status_code, 400)
        invalid_size = self.client.get(
            f"/events/roster-imports/{batch.pk}/rows?code={self.event.code}&pageSize=101"
        )
        self.assertEqual(invalid_size.status_code, 400)
        page = self.client.get(
            f"/events/roster-imports/{batch.pk}/rows?code={self.event.code}&pageSize=1&page=2"
        )
        self.assertEqual(page.status_code, 200)
        self.assertEqual(page.data["pagination"]["pages"], 2)
        self.assertEqual(len(page.data["rows"]), 1)

        self.assertEqual(self.commit(batch).status_code, 201)
        cannot_cancel = self.client.delete(
            f"/events/roster-imports/{batch.pk}?code={self.event.code}"
        )
        self.assertEqual(cannot_cancel.status_code, 409)

    def test_roster_endpoints_consistently_reject_non_organizers(self):
        batch = self.preview("name,email\nDenied,denied-edge@example.com")
        participant_id = uuid.uuid4()
        self.authenticate(self.outsider)
        requests = [
            self.client.put(
                f"/events/roster-imports/{batch.pk}?code={self.event.code}",
                {},
                format="json",
            ),
            self.client.delete(f"/events/roster-imports/{batch.pk}?code={self.event.code}"),
            self.client.get(f"/events/roster-imports/{batch.pk}/rows?code={self.event.code}"),
            self.client.post(
                f"/events/roster-imports/{batch.pk}/commit?code={self.event.code}",
                {},
                format="json",
            ),
            self.client.get(f"/events/roster/{participant_id}/schedule?code={self.event.code}"),
            self.client.patch(
                f"/events/roster/{participant_id}?code={self.event.code}",
                {},
                format="json",
            ),
            self.client.patch(
                f"/events/roster/bulk?code={self.event.code}",
                {},
                format="json",
            ),
        ]
        self.assertEqual([response.status_code for response in requests], [403] * len(requests))
