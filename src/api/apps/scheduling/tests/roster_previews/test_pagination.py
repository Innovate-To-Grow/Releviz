import uuid
from datetime import timedelta

from django.utils import timezone

from apps.authn.tests.support.members import create_member
from apps.scheduling.models import Participant, ParticipantGroup, RosterImportBatch, Weight
from apps.scheduling.tests.roster_imports.fixtures import RosterImportApiCase


class PaginationTests(RosterImportApiCase):
    def test_expiry_cancel_and_organizer_only_access_scrub_preview_rows(self):
        preview = self.paste("name,email\nPerson,person@example.com")
        import_id = preview.data["import"]["id"]
        batch = RosterImportBatch.objects.get(pk=import_id)
        batch.expires_at = timezone.now() - timedelta(seconds=1)
        batch.save(update_fields=["expires_at", "updated_at"])

        expired = self.client.get(f"/events/roster-imports/{import_id}/rows?code={self.event.code}")
        self.assertEqual(expired.status_code, 410)
        batch.refresh_from_db()
        self.assertEqual(batch.status, RosterImportBatch.Status.EXPIRED)
        self.assertEqual(batch.rows.count(), 0)

        fresh = self.paste("name,email\nPerson,two@example.com")
        fresh_id = fresh.data["import"]["id"]
        canceled = self.client.delete(f"/events/roster-imports/{fresh_id}?code={self.event.code}")
        self.assertEqual(canceled.status_code, 200)
        self.assertEqual(canceled.data["status"], "canceled")

        self.authenticate(self.outsider)
        forbidden = self.client.get(f"/events/roster?code={self.event.code}")
        self.assertEqual(forbidden.status_code, 403)
        self.assertIn("no-store", forbidden["Cache-Control"])

    def test_paginated_roster_schedule_and_patch_and_bulk_updates(self):
        full_member = create_member("full@example.com", "Full", "Member")
        preview = self.paste(
            "name,email,group\n"
            "One,one@example.com,A\n"
            "Two,two@example.com,A\n"
            "Full User,full@example.com,B\n"
        )
        self.assertEqual(self.commit(preview.data["import"]["id"]).status_code, 201)

        # Groups are rows: the import created one per distinct name, and the
        # stats entries carry the row's pk as ``id``.
        group_a = ParticipantGroup.objects.get(event=self.event, name="A")
        group_b = ParticipantGroup.objects.get(event=self.event, name="B")
        roster = self.client.get(f"/events/roster?code={self.event.code}&pageSize=2")
        self.assertEqual(roster.status_code, 200)
        self.assertEqual(len(roster.data["participants"]), 2)
        self.assertEqual(roster.data["pagination"]["total"], 3)
        self.assertEqual(
            roster.data["stats"]["groups"],
            [
                {"id": group_a.pk, "name": "A", "count": 2, "weight": 1.0, "included": True},
                {"id": group_b.pk, "name": "B", "count": 1, "weight": 1.0, "included": True},
            ],
        )
        self.assertNotIn("availabilityInperson", roster.data["participants"][0])
        self.assertEqual(roster.data["participants"][0]["group"], "A")
        self.assertEqual(
            roster.data["participants"][0]["groups"], [{"id": group_a.pk, "name": "A"}]
        )
        self.assertFalse(roster.data["participants"][0]["allGroups"])

        full_participant = Participant.objects.get(event=self.event, member=full_member)
        schedule = self.client.get(
            f"/events/roster/{full_participant.pk}/schedule?code={self.event.code}"
        )
        self.assertEqual(schedule.status_code, 200)
        self.assertEqual(schedule.data["participant"]["memberId"], str(full_member.pk))
        # Imported and untouched: the organizer may enter it until the person responds.
        self.assertTrue(schedule.data["participant"]["canOrganizerEditAvailability"])
        self.assertIn("availabilityInperson", schedule.data["schedule"])

        patched = self.client.patch(
            f"/events/roster/{full_participant.pk}?code={self.event.code}",
            {
                "expectedVersion": full_participant.version,
                "weight": 0.3,
                "included": False,
                "group": "C",
            },
            format="json",
        )
        self.assertEqual(patched.status_code, 200)
        self.assertEqual(patched.data["participant"]["weight"], 0.3)
        self.assertFalse(patched.data["participant"]["included"])
        self.assertEqual(patched.data["participant"]["group"], "C")
        # The cell created group C; B is emptied but stays as a row.
        group_c = ParticipantGroup.objects.get(event=self.event, name="C")
        self.assertEqual(patched.data["participant"]["groups"], [{"id": group_c.pk, "name": "C"}])
        self.assertEqual(
            patched.data["groups"],
            [
                {"id": group_a.pk, "name": "A", "count": 2, "weight": 1.0, "included": True},
                {"id": group_b.pk, "name": "B", "count": 0, "weight": None, "included": None},
                {"id": group_c.pk, "name": "C", "count": 1, "weight": 0.3, "included": False},
            ],
        )
        stale = self.client.patch(
            f"/events/roster/{full_participant.pk}?code={self.event.code}",
            {"expectedVersion": full_participant.version, "weight": 0.8},
            format="json",
        )
        self.assertEqual(stale.status_code, 409)
        self.assertEqual(stale.data["error"], "The participant changed in another session.")
        # The payload carries the row as it now stands so the organizer can
        # reload it without refetching the roster.
        self.assertEqual(stale.data["participant"]["id"], str(full_participant.pk))
        self.assertEqual(stale.data["participant"]["weight"], 0.3)
        self.assertFalse(stale.data["participant"]["included"])
        self.assertEqual(stale.data["participant"]["group"], "C")
        self.assertEqual(
            stale.data["participant"]["version"],
            patched.data["participant"]["version"],
        )

        bulk = self.client.patch(
            f"/events/roster/bulk?code={self.event.code}",
            {
                "group": "A",
                "updates": {"weight": 0.6, "included": False},
                "idempotencyKey": str(uuid.uuid4()),
            },
            format="json",
        )
        self.assertEqual(bulk.status_code, 200)
        self.assertEqual(bulk.data["matchedCount"], 2)
        self.assertEqual(
            Weight.objects.filter(event=self.event, weight=0.6, included=False).count(),
            2,
        )
        # Group stats report the shared weight, or null once members differ.
        regrouped = self.client.get(f"/events/roster?code={self.event.code}")
        self.assertEqual(regrouped.status_code, 200)
        self.assertEqual(
            regrouped.data["stats"]["groups"],
            [
                {"id": group_a.pk, "name": "A", "count": 2, "weight": 0.6, "included": False},
                {"id": group_b.pk, "name": "B", "count": 0, "weight": None, "included": None},
                {"id": group_c.pk, "name": "C", "count": 1, "weight": 0.3, "included": False},
            ],
        )
        one = Participant.objects.get(event=self.event, participant_name="One")
        split = self.client.patch(
            f"/events/roster/{one.pk}?code={self.event.code}",
            {"expectedVersion": one.version, "weight": 0.9},
            format="json",
        )
        self.assertEqual(split.status_code, 200)
        # Group stats describe the whole roster even while a filter is active.
        mixed = self.client.get(f"/events/roster?code={self.event.code}&group=C")
        self.assertEqual(mixed.data["pagination"]["total"], 1)
        self.assertEqual(
            mixed.data["stats"]["groups"],
            [
                {"id": group_a.pk, "name": "A", "count": 2, "weight": None, "included": False},
                {"id": group_b.pk, "name": "B", "count": 0, "weight": None, "included": None},
                {"id": group_c.pk, "name": "C", "count": 1, "weight": 0.3, "included": False},
            ],
        )
