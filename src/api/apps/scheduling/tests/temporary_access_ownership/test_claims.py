import uuid
from datetime import timedelta

from django.utils import timezone

from apps.scheduling.models import Event, EventInvitation, FinalMeeting, Participant
from apps.scheduling.tests.temporary_access_ownership.fixtures import (
    ResponseOwnershipCase,
    client_for,
)


class ClaimsTests(ResponseOwnershipCase):
    def test_self_claim_persists_on_conflict_and_values_match(self):
        with self.subTest("stale version, different values"):
            member = self.fresh_full_account("stale-diff")
            stale = self.version(member)
            self.assertEqual(self.organizer_write(member).status_code, 200)
            conflict = self.put(
                client_for(member),
                member,
                {"availabilityInperson": [1, 0], "submitted": 0, "expectedVersion": stale},
            )
            self.assertEqual(conflict.status_code, 409, conflict.data)
            self.assertEqual(conflict.data["errorCode"], "participant_version_conflict")
            self.assertIsNotNone(self.row(member).response_claimed_at)
            self.assertIsNotNone(
                EventInvitation.objects.get(event=self.event, member=member).accepted_at
            )
            self.assert_owned_denial(self.organizer_write(member, (1, 1)))

        with self.subTest("stale version, identical values"):
            member = self.fresh_full_account("stale-same")
            stale = self.version(member)
            self.assertEqual(self.organizer_write(member).status_code, 200)
            same = self.put(
                client_for(member),
                member,
                {"availabilityInperson": [0, 1], "submitted": 0, "expectedVersion": stale},
            )
            self.assertEqual(same.status_code, 200, same.data)
            self.assertIsNotNone(self.row(member).response_claimed_at)

        with self.subTest("current version, identical values"):
            member = self.fresh_full_account("current-same")
            row = self.row(member)
            same = self.put(
                client_for(member),
                member,
                {
                    "availabilityInperson": row.availability_inperson,
                    "submitted": 0,
                    "expectedVersion": row.version,
                },
            )
            self.assertEqual(same.status_code, 200, same.data)
            claimed = self.row(member)
            self.assertIsNotNone(claimed.response_claimed_at)
            # Claiming is not an edit: the response version stays put.
            self.assertEqual(claimed.version, row.version)

    def test_rejected_self_writes_do_not_claim(self):
        def pass_deadline(member):
            Event.objects.filter(pk=self.event.pk).update(
                response_deadline=timezone.now() - timedelta(minutes=1)
            )

        def reopen_deadline(member):
            Event.objects.filter(pk=self.event.pk).update(response_deadline=None)

        def remove(member):
            Participant.objects.filter(pk=self.row(member).pk).update(hidden=True)

        def restore(member):
            Participant.objects.filter(pk=self.row(member).pk).update(hidden=False)

        def noop(member):
            return None

        cases = [
            ("428", {"availabilityInperson": [1, 0]}, noop, noop, 428),
            ("deadline", {"availabilityInperson": [1, 0]}, pass_deadline, reopen_deadline, 409),
            ("removed", {"availabilityInperson": [1, 0]}, remove, restore, 403),
            ("invalid", {"availabilityInperson": [7, 0]}, noop, noop, 400),
            ("rename", {"name": "Self label"}, noop, noop, 403),
            ("empty", {}, noop, noop, 200),
        ]
        for index, (label, body, before, after, status) in enumerate(cases):
            with self.subTest(label):
                member = self.fresh_full_account(f"rejected-{index}")
                before(member)
                if label not in {"428", "empty"}:
                    body = {**body, "expectedVersion": self.version(member)}
                response = self.put(client_for(member), member, body)
                self.assertEqual(response.status_code, status, response.data)
                after(member)
                self.assertIsNone(self.row(member).response_claimed_at)
                self.assertEqual(self.organizer_write(member).status_code, 200)

    def test_join_claims_new_and_existing_rows(self):
        self.assertEqual(self.add_only().status_code, 201)
        joined = self.full_client.post(f"/events/participants?code={self.event.code}", {})
        self.assertEqual(joined.status_code, 200, joined.data)
        self.assertNotIn("canOrganizerEditAvailability", joined.data["participant"])
        claimed_at = self.row(self.full_member).response_claimed_at
        self.assertIsNotNone(claimed_at)
        self.assert_owned_denial(self.organizer_write(self.full_member))

        other = self.create_event("OWNED002")
        self_joined = self.full_client.post(f"/events/participants?code={other.code}", {})
        self.assertEqual(self_joined.status_code, 201, self_joined.data)
        self.assertIsNotNone(self.row(self.full_member, event=other).response_claimed_at)

        again = self.full_client.post(f"/events/participants?code={self.event.code}", {})
        self.assertEqual(again.status_code, 200, again.data)
        self.assertEqual(self.row(self.full_member).response_claimed_at, claimed_at)

    def test_organizer_fills_unclaimed_full_account_after_deadline(self):
        self.assertEqual(self.add_only().status_code, 201)
        Event.objects.filter(pk=self.event.pk).update(
            response_deadline=timezone.now() - timedelta(minutes=1)
        )
        filled = self.organizer_write(self.full_member)
        self.assertEqual(filled.status_code, 200, filled.data)

        Event.objects.filter(pk=self.event.pk).update(status=Event.Status.CLOSED)
        closed = self.organizer_write(self.full_member, (1, 1))
        self.assertEqual(closed.status_code, 409, closed.data)
        self.assertEqual(closed.data["errorCode"], "participant_response_locked")

        Event.objects.filter(pk=self.event.pk).update(status=Event.Status.ACTIVE)
        now = timezone.now()
        FinalMeeting.objects.create(
            event=self.event,
            starts_at=now + timedelta(days=1),
            ends_at=now + timedelta(days=1, hours=1),
            timezone=self.event.timezone,
            channel="inperson",
            location=self.event.location,
            calendar_uid=f"{uuid.uuid4()}@releviz.local",
            confirmed_by=self.organizer,
            confirmed_at=now,
        )
        confirmed = self.organizer_write(self.full_member, (1, 1))
        self.assertEqual(confirmed.status_code, 409, confirmed.data)
        self.assertEqual(confirmed.data["errorCode"], "participant_response_locked")
        self.assertIsNone(self.row(self.full_member).response_claimed_at)
