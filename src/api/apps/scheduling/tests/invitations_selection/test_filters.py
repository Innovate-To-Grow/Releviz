import uuid

from django.db import connection
from django.test import override_settings
from django.test.utils import CaptureQueriesContext

from apps.mail.models import EmailDeliveryJob, EmailDeliveryRequest
from apps.scheduling.tests.invitations_selection.fixtures import (
    NO_SKIPS,
    RosterInvitationPreviewCase,
)


class FiltersTests(RosterInvitationPreviewCase):
    def test_filter_selection_sends_to_the_matching_people(self):
        people = self.mixed_roster()
        key = str(uuid.uuid4())

        narrowed = self.post({"filter": {"search": "ada"}, "preview": True})
        self.assertEqual(narrowed.status_code, 200, narrowed.data)
        self.assertEqual(narrowed.data["requestedCount"], 1)
        self.assertEqual(narrowed.data["willSend"], 1)

        sent = self.post({"filter": {"all": True}, "resend": True, "idempotencyKey": key})
        self.assertEqual(sent.status_code, 202, sent.data)
        self.assertEqual(sent.data["requestedCount"], 6)
        self.assertEqual(sent.data["queuedCount"], 2)
        self.assertEqual(sent.data["willSend"], 2)
        self.assertEqual(
            sent.data["skipped"],
            {"alreadyInvited": 0, "noEmail": 2, "organizer": 1, "inFlight": 1},
        )
        self.assertEqual(
            sorted(
                EmailDeliveryJob.objects.filter(status=EmailDeliveryJob.Status.PENDING)
                .exclude(invitation=self.invitation_for(people["Hal"]))
                .values_list("recipient", flat=True)
            ),
            ["ada@example.com", "grace@example.com"],
        )

        replay = self.post({"filter": {"all": True}, "resend": True, "idempotencyKey": key})
        self.assertEqual(replay.status_code, 202, replay.data)
        self.assertTrue(replay.data["idempotent"])
        self.assertEqual(replay.data["willSend"], 2)
        self.assertEqual(
            replay.data["skipped"],
            {"alreadyInvited": 0, "noEmail": 2, "organizer": 1, "inFlight": 1},
        )
        mismatch = self.post({"filter": {"search": "ada"}, "resend": True, "idempotencyKey": key})
        self.assertEqual(mismatch.status_code, 409, mismatch.data)
        self.assertEqual(EmailDeliveryRequest.objects.filter(event=self.event).count(), 1)

        for payload, message in [
            ({}, "Provide participantIds or filter."),
            (
                {"participantIds": [str(people["Ada"].pk)], "filter": {"all": True}},
                "Provide participantIds or filter.",
            ),
            ({"filter": "everyone"}, "filter must be an object."),
            ({"filter": {}}, "filter must contain a participant filter or explicit all=true."),
            ({"filter": {"all": False}}, "filter.all must be true when provided."),
            ({"filter": {"bogus": 1}}, "Unknown participant filter: bogus."),
            ({"filter": {"submitted": "maybe"}}, "submitted must be true or false."),
        ]:
            with self.subTest(payload=payload):
                response = self.post({**payload, "preview": True})
                self.assertEqual(response.status_code, 400, response.data)
                self.assertEqual(response.data["error"], message)

        with override_settings(ROSTER_IMPORT_MAX_ROWS=1):
            too_many = self.post({"filter": {"all": True}, "preview": True})
        self.assertEqual(too_many.status_code, 400, too_many.data)
        self.assertEqual(too_many.data["error"], "participantIds may contain at most 1 entries.")

    def test_addresses_resolve_in_a_fixed_number_of_queries(self):
        """A preview of a large selection costs the same queries as a small one.

        People without an invitation are the ones whose address is not on an
        invitation row: someone who joined with the code, with or without a
        primary contact email, or someone the organizer manages. The whole
        selection is classified under the event lock, so their addresses must
        be looked up together, not one person at a time.
        """

        def add_people(indexes):
            for index in indexes:
                self.self_joined(index)
                self.self_joined(index + 100, primary_contact=False)
                self.add_person(f"Managed {index}", managed=True)

        def preview_everyone():
            with CaptureQueriesContext(connection) as captured:
                response = self.post({"filter": {"all": True}, "preview": True})
            self.assertEqual(response.status_code, 200, response.data)
            return response.data, [query["sql"] for query in captured.captured_queries]

        add_people(range(3))
        # A preview spends no request budget, so even the first one touches
        # no rate-limit bucket and needs no warm-up.
        small, small_queries = preview_everyone()
        self.assertEqual(small["requestedCount"], 9)
        self.assertEqual(small["willSend"], 3)
        self.assertEqual(small["skipped"], {**NO_SKIPS, "noEmail": 6})

        add_people(range(3, 13))
        large, large_queries = preview_everyone()
        self.assertEqual(large["requestedCount"], 39)
        self.assertEqual(large["willSend"], 13)
        self.assertEqual(large["skipped"], {**NO_SKIPS, "noEmail": 26})

        self.assertEqual(len(large_queries), len(small_queries))
        contact_lookups = [
            sql for sql in large_queries if sql.startswith('SELECT "authn_contactemail"')
        ]
        self.assertEqual(len(contact_lookups), 1, contact_lookups)
