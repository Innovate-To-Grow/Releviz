import uuid

from django.utils import timezone

from apps.mail.models import EmailDeliveryRequest, EmailMessageLog
from apps.mail.services import enqueue_email_job
from apps.scheduling.endpoints.roster_data import overview as roster_queries
from apps.scheduling.models import Participant
from apps.scheduling.services.invitations import mark_invitation_for_member
from apps.scheduling.services.roster_queries import identity as roster_helpers
from apps.scheduling.tests.roster_requests.fixtures import RosterImportDatabaseEdgeCase
from apps.scheduling.tests.roster_requests.invalid_updates import (
    assert_group_and_weight_edits,
    assert_invalid_participant_updates,
)


class FiltersTests(RosterImportDatabaseEdgeCase):
    def test_roster_filters_schedule_and_participant_patch_edge_contracts(self):
        self.assertIsNone(roster_queries.latest_delivery_request(self.event))
        self.assertIsNone(roster_helpers.participant_for_path(self.event, "not-an-identity"))

        batch = self.preview(
            "name,email,group,included\n"
            "Ada,ada-filter-edge@example.com,Faculty,true\n"
            "Grace,grace-filter-edge@example.com,,false"
        )
        self.assertEqual(self.commit(batch).status_code, 201)
        ada = self.event.participants.get(participant_name="Ada")
        grace = self.event.participants.get(participant_name="Grace")
        member_identity = roster_helpers.participant_identity_query([str(ada.member_id)])
        self.assertEqual(
            Participant.objects.filter(event=self.event).filter(member_identity).get(),
            ada,
        )
        ada.submitted = True
        ada.save(update_fields=["submitted", "updated_at"])
        ada_invitation = self.event.invitations.get(member=ada.member)
        ada_invitation.first_sent_at = timezone.now()
        ada_invitation.save(update_fields=["first_sent_at", "updated_at"])
        mark_invitation_for_member(event=self.event, member=ada.member, submitted=True)
        invitation = self.event.invitations.get(member=grace.member)
        invitation.first_sent_at = timezone.now()
        invitation.save(update_fields=["first_sent_at", "updated_at"])
        delivery_job, _created = enqueue_email_job(
            idempotency_key="roster-latest-delivery",
            message_type=EmailMessageLog.MessageType.INVITATION,
            recipient=grace.member.email,
            subject="Roster delivery",
            body="Invitation",
            message_id="<roster-latest-delivery@releviz.local>",
            event=self.event,
            invitation=invitation,
        )
        delivery_request = EmailDeliveryRequest.objects.create(
            event=self.event,
            requested_by=self.organizer,
            operation=EmailDeliveryRequest.Operation.INVITATION,
            idempotency_key=uuid.uuid4(),
            request_fingerprint="d" * 64,
            recipient_count=1,
            created_job_count=1,
        )
        delivery_request.jobs.add(delivery_job)

        for query, total in [
            ("search=ada-filter", 1),
            ("search=FACUL", 1),
            ("group=Faculty", 1),
            ("group=faculty", 1),
            ("group=Nobody", 0),
            ("group=__ungrouped__", 1),
            ("submitted=yes", 1),
            ("submitted=no", 1),
            ("included=true", 1),
            ("included=false", 1),
            ("invitationStatus=accepted", 1),
            ("invitationStatus=sent", 1),
            ("invitationStatus=submitted", 1),
            ("invitationStatus=invited", 1),
            ("invitationStatus=opened", 1),
            ("accountAccess=temporary", 2),
        ]:
            with self.subTest(query=query):
                response = self.client.get(f"/events/roster?code={self.event.code}&{query}")
                self.assertEqual(response.status_code, 200, response.data)
                self.assertEqual(response.data["pagination"]["total"], total)
                self.assertEqual(
                    response.data["latestDeliveryRequest"]["delivery"]["pending"],
                    1,
                )
        legacy_bulk = self.client.patch(
            f"/events/roster/bulk?code={self.event.code}",
            {
                "filter": {"invitationStatus": "invited"},
                "updates": {"group": "Sent"},
                "idempotencyKey": str(uuid.uuid4()),
            },
            format="json",
        )
        self.assertEqual(legacy_bulk.status_code, 200, legacy_bulk.data)
        self.assertEqual(legacy_bulk.data["matchedCount"], 1)
        self.assertEqual(legacy_bulk.data["updatedCount"], 1)
        grace.refresh_from_db()
        self.assertEqual(list(grace.groups.values_list("name", flat=True)), ["Sent"])
        for query in [
            "submitted=maybe",
            "included=maybe",
            "invitationStatus=bad",
            "accountAccess=bad",
            "page=0",
        ]:
            with self.subTest(query=query):
                self.assertEqual(
                    self.client.get(f"/events/roster?code={self.event.code}&{query}").status_code,
                    400,
                )

        assert_invalid_participant_updates(self, ada)

        unchanged = self.client.patch(
            f"/events/roster/{ada.pk}?code={self.event.code}",
            {
                "expectedVersion": ada.version,
                "name": "Ada",
                "group": "Faculty",
                "weight": 1,
                "included": True,
            },
            format="json",
        )
        self.assertEqual(unchanged.status_code, 200, unchanged.data)
        self.assertEqual(unchanged.data["participant"]["version"], ada.version)

        assert_group_and_weight_edits(self, ada)
