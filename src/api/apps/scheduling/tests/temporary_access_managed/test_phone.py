import uuid
from unittest.mock import patch

from apps.authn.security.limits import RateLimitDecision
from apps.scheduling.models import Participant
from apps.scheduling.tests.temporary_access_managed.fixtures import OrganizerManagedParticipantCase


class PhoneTests(OrganizerManagedParticipantCase):
    def test_managed_people_do_not_consume_the_invitation_recipient_quota(self):
        quota_denied = RateLimitDecision(allowed=False, retry_after=9)
        with patch(
            "apps.scheduling.endpoints.participants.managed.consume_request_rate_limit",
            return_value=quota_denied,
        ) as quota:
            added = self.add_managed("Grandma Ruth")
            self.assertEqual(added.status_code, 201, added.data)
            quota.assert_not_called()
            throttled = self.add_person("Third Person", email="third@example.com")
        self.assertEqual(throttled.status_code, 429)
        quota.assert_called_once()

    def test_patch_edits_the_phone_of_a_roster_row(self):
        created = self.add_managed("Grandma Ruth")
        self.assertEqual(created.status_code, 201, created.data)
        participant = Participant.objects.get(member_id=created.data["participant"]["id"])
        version = participant.version
        url = f"/events/roster/{participant.pk}?code={self.event.code}"

        patched = self.organizer_client.patch(
            url,
            {"phone": "+1 (555) 123-4567", "expectedVersion": version},
            format="json",
        )
        self.assertEqual(patched.status_code, 200, patched.data)
        self.assertEqual(patched.data["participant"]["phone"], "+1 (555) 123-4567")
        self.assertEqual(patched.data["participant"]["version"], version + 1)
        participant.refresh_from_db()
        self.assertEqual(participant.contact_phone, "+1 (555) 123-4567")

        for label, phone, message in (
            ("invalid", "call me", "Enter a valid phone number."),
            ("too long", "1" * 33, "Phone is too long (max 32)."),
        ):
            with self.subTest(label=label):
                rejected = self.organizer_client.patch(
                    url,
                    {"phone": phone, "expectedVersion": version + 1},
                    format="json",
                )
                self.assertEqual(rejected.status_code, 400, rejected.data)
                self.assertEqual(rejected.data["error"], message)
        participant.refresh_from_db()
        self.assertEqual(participant.contact_phone, "+1 (555) 123-4567")
        self.assertEqual(participant.version, version + 1)

        unchanged = self.organizer_client.patch(
            url,
            {"phone": " +1 (555) 123-4567 ", "expectedVersion": version + 1},
            format="json",
        )
        self.assertEqual(unchanged.status_code, 200, unchanged.data)
        self.assertEqual(unchanged.data["participant"]["version"], version + 1)

        cleared = self.organizer_client.patch(
            url,
            {"phone": "", "expectedVersion": version + 1},
            format="json",
        )
        self.assertEqual(cleared.status_code, 200, cleared.data)
        self.assertEqual(cleared.data["participant"]["phone"], "")
        self.assertEqual(cleared.data["participant"]["version"], version + 2)
        participant.refresh_from_db()
        self.assertEqual(participant.contact_phone, "")

    def test_roster_search_and_filters_see_managed_rows(self):
        self.assertEqual(
            self.add_managed("Grandma Ruth", phone="+1 (555) 123-4567").status_code, 201
        )
        self.assertEqual(self.add_managed("Uncle Bob").status_code, 201)
        joined = self.organizer_client.post(
            f"/events/participants?code={self.event.code}",
            {},
            format="json",
        )
        self.assertEqual(joined.status_code, 201)

        self.assertEqual(
            [row["name"] for row in self.roster_rows("&search=555")],
            ["Grandma Ruth"],
        )
        self.assertEqual(
            [row["name"] for row in self.roster_rows("&search=organizer@")],
            ["Grandma Ruth", "Uncle Bob", "Event Owner"],
        )
        roster = self.organizer_client.get(f"/events/roster?code={self.event.code}&search=123-4567")
        self.assertEqual(roster.status_code, 200, roster.data)
        self.assertEqual([row["name"] for row in roster.data["participants"]], ["Grandma Ruth"])
        self.assertEqual(
            [row["name"] for row in self.roster_rows("&invitationStatus=not_sent")],
            ["Grandma Ruth", "Uncle Bob", "Event Owner"],
        )
        self.assertEqual(
            [row["name"] for row in self.roster_rows("&accountAccess=temporary")],
            ["Grandma Ruth", "Uncle Bob"],
        )

        bulk = self.organizer_client.patch(
            f"/events/roster/bulk?code={self.event.code}",
            {
                "filter": {"accountAccess": "temporary"},
                "updates": {"group": "Family"},
                "idempotencyKey": str(uuid.uuid4()),
            },
            format="json",
        )
        self.assertEqual(bulk.status_code, 200, bulk.data)
        self.assertEqual(bulk.data["matchedCount"], 2)
        self.assertEqual(bulk.data["updatedCount"], 2)
        self.assertEqual(
            sorted(
                Participant.objects.filter(event=self.event, groups__name="Family").values_list(
                    "participant_name", flat=True
                )
            ),
            ["Grandma Ruth", "Uncle Bob"],
        )
