from apps.scheduling.models import EventInvitation, Participant
from apps.scheduling.tests.invitations_api.fixtures import InvitationApiCase
from apps.scheduling.tests.invitations_api.reminder_replay import assert_reminder_replay_and_failure


class ReplayTests(InvitationApiCase):
    def test_join_submit_and_reminder_api_replay_and_failure(self):
        EventInvitation.objects.create(
            event=self.event,
            email="participant@example.com",
            member=self.participant,
            invited_by=self.organizer,
        )
        self.authenticate(self.participant)
        join = self.client.post(
            f"/events/participants?code={self.event.code}",
            {},
            format="json",
        )
        self.assertEqual(join.status_code, 201)
        invitation = EventInvitation.objects.get(email="participant@example.com")
        self.assertEqual(invitation.status, EventInvitation.Status.JOINED)

        draft = self.client.put(
            f"/events/participants/update?code={self.event.code}"
            f"&participantId={self.participant.pk}",
            {
                "availabilityInperson": [1, 0],
                "submitted": 0,
                "expectedVersion": join.data["participant"]["version"],
            },
            format="json",
        )
        self.assertEqual(draft.status_code, 200)
        invitation.refresh_from_db()
        self.assertEqual(invitation.status, EventInvitation.Status.DRAFT_SAVED)

        repeated_draft = self.client.put(
            f"/events/participants/update?code={self.event.code}"
            f"&participantId={self.participant.pk}",
            {
                "availabilityInperson": [1, 0],
                "submitted": 0,
                "expectedVersion": draft.data["participant"]["version"],
            },
            format="json",
        )
        self.assertEqual(repeated_draft.status_code, 200)
        self.assertEqual(
            repeated_draft.data["participant"]["version"],
            draft.data["participant"]["version"],
        )

        update = self.client.put(
            f"/events/participants/update?code={self.event.code}"
            f"&participantId={self.participant.pk}",
            {
                "submitted": 1,
                "expectedVersion": draft.data["participant"]["version"],
            },
            format="json",
        )
        self.assertEqual(update.status_code, 200)
        invitation.refresh_from_db()
        self.assertEqual(invitation.status, EventInvitation.Status.SUBMITTED)
        self.assertTrue(
            Participant.objects.get(member=self.participant, event=self.event).submitted
        )
        unchanged_submitted_schedule = self.client.put(
            f"/events/participants/update?code={self.event.code}"
            f"&participantId={self.participant.pk}",
            {
                "availabilityInperson": [1, 0],
                "expectedVersion": update.data["participant"]["version"],
            },
            format="json",
        )
        self.assertEqual(unchanged_submitted_schedule.status_code, 200)

        self.authenticate(self.organizer)
        unchanged_group = self.client.put(
            f"/events/participants/update?code={self.event.code}"
            f"&participantId={self.participant.pk}",
            {"groupName": None},
            format="json",
        )
        self.assertEqual(unchanged_group.status_code, 200)

        assert_reminder_replay_and_failure(self)
