import json
from datetime import timedelta
from unittest.mock import patch

from django.utils import timezone

from apps.core.utils.logging import JsonFormatter
from apps.scheduling.models import Event, EventInvitation, Participant, ScheduleEditRecord
from apps.scheduling.services.slots.availability import default_availability
from apps.scheduling.tests.temporary_access_ownership.fixtures import (
    ResponseOwnershipCase,
    client_for,
)


class GuardTests(ResponseOwnershipCase):
    def test_guard_claims_rows_with_self_evidence(self):
        def self_record(member):
            row = self.row(member)
            ScheduleEditRecord.objects.create(
                event=self.event,
                participant=row,
                actor=member,
                actor_identifier=member.pk,
                source=ScheduleEditRecord.Source.SELF,
                action=ScheduleEditRecord.Action.DRAFT,
                participant_version=row.version,
            )

        def accepted(member):
            EventInvitation.objects.filter(event=self.event, member=member).update(
                accepted_at=timezone.now()
            )

        def email_only(member):
            invitation = EventInvitation.objects.get(event=self.event, member=member)
            invitation.delete()
            EventInvitation.objects.create(
                event=self.event, email=invitation.email, member=None, invited_by=self.organizer
            )

        cases = [("self record", self_record), ("accepted", accepted), ("email", email_only)]
        for index, (label, evidence) in enumerate(cases):
            with self.subTest(label):
                member = self.fresh_full_account(f"guard-{index}")
                evidence(member)
                version = self.version(member)
                with patch(
                    "apps.scheduling.endpoints.participant_edits.access.security_logger"
                ) as log:
                    denied = self.organizer_write(member)
                self.assert_owned_denial(denied)
                self.assertEqual(
                    log.warning.call_args.kwargs["extra"]["denial_reason"],
                    "participant_owns_response",
                )
                self.assertEqual(log.warning.call_args.kwargs["extra"]["account_access"], "full")
                stamped = self.row(member)
                self.assertIsNotNone(stamped.response_claimed_at)
                self.assertEqual(stamped.version, version)
                self.assertFalse(self.roster_row(member)["canOrganizerEditAvailability"])

        with self.subTest("organizer records only"):
            member = self.fresh_full_account("guard-organizer")
            self.assertEqual(self.organizer_write(member).status_code, 200)
            with patch("apps.scheduling.endpoints.participant_edits.access.security_logger") as log:
                again = self.organizer_write(member, (1, 1))
            self.assertEqual(again.status_code, 200, again.data)
            log.warning.assert_not_called()
            self.assertEqual(log.info.call_args.args[0], "organizer_participant_response_updated")
            self.assertEqual(log.info.call_args.kwargs["extra"]["account_access"], "full")
            self.assertIsNone(self.row(member).response_claimed_at)

    def test_audit_log_lines_keep_the_account_class(self):
        # Production logs keep only allow-listed fields, and the account class is
        # what tells an organizer write to a full account from a temporary co-edit.
        member = self.fresh_full_account("audit")
        with self.assertLogs("releviz.security", level="INFO") as captured:
            self.assertEqual(self.organizer_write(member).status_code, 200)
            own = self.put(
                client_for(member),
                member,
                {"availabilityInperson": [1, 0], "expectedVersion": self.version(member)},
            )
            self.assertEqual(own.status_code, 200, own.data)
            self.assert_owned_denial(self.organizer_write(member, (1, 1)))
        lines = {
            line["event"]: line
            for line in (json.loads(JsonFormatter().format(record)) for record in captured.records)
        }
        self.assertEqual(lines["organizer_participant_response_updated"]["account_access"], "full")
        denied = lines["organizer_participant_edit_denied"]
        self.assertEqual(denied["account_access"], "full")
        self.assertEqual(denied["denial_reason"], "participant_owns_response")

    def test_organizer_own_row_is_never_organizer_editable(self):
        # Imports used to bind a row carrying the organizer's own address to the
        # organizer (they now add an organizer-managed person), which left an
        # unclaimed row like this one on older rosters.
        Participant.objects.create(
            event=self.event,
            member=self.organizer,
            participant_name="Owner Row",
            availability_inperson=default_availability(self.event),
            availability_virtual=default_availability(self.event),
        )
        EventInvitation.objects.create(
            event=self.event,
            email="owner@example.com",
            member=self.organizer,
            invited_by=self.organizer,
        )
        own = self.row(self.organizer)
        self.assertIsNone(own.response_claimed_at)
        self.assertFalse(self.roster_row(self.organizer)["canOrganizerEditAvailability"])

        Event.objects.filter(pk=self.event.pk).update(
            response_deadline=timezone.now() - timedelta(minutes=1)
        )

        def own_write():
            # The drawer never opens on the organizer's own row, so no name is sent.
            return self.put(
                self.organizer_client,
                self.organizer,
                {
                    "availabilityInperson": [0, 1],
                    "submitted": 0,
                    "expectedVersion": self.version(self.organizer),
                },
            )

        with patch("apps.scheduling.endpoints.participant_edits.access.security_logger") as log:
            late = own_write()
        self.assertEqual(late.status_code, 409, late.data)
        self.assertEqual(late.data["errorCode"], "participant_response_locked")
        log.warning.assert_not_called()

        Event.objects.filter(pk=self.event.pk).update(response_deadline=None)
        saved = own_write()
        self.assertEqual(saved.status_code, 200, saved.data)
        own.refresh_from_db()
        self.assertIsNotNone(own.response_claimed_at)
        self.assertEqual(own.schedule_edit_records.get().source, ScheduleEditRecord.Source.SELF)
