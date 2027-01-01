from rest_framework.test import APIClient

from apps.authn.models import EmailAuthChallenge
from apps.authn.tests.support.members import create_member, token_for
from apps.scheduling.models import Participant
from apps.scheduling.tests.temporary_access_session.fixtures import TemporaryParticipantAccessCase


class ParticipantEmailTests(TemporaryParticipantAccessCase):
    def test_participant_email_and_account_access_remain_organizer_private(self):
        created = self.create_managed()
        managed = Participant.objects.get(member_id=created.data["participant"]["id"])
        managed.availability_inperson = [1, 1]
        managed.availability_virtual = [1, 1]
        managed.submitted = True
        managed.save()

        viewer = create_member("viewer@example.com", "Other", "Participant")
        viewer_client = APIClient()
        viewer_client.credentials(HTTP_AUTHORIZATION=f"Bearer {token_for(viewer)}")
        joined = viewer_client.post(
            f"/events/participants?code={self.event.code}",
            {},
            format="json",
        )
        self.assertEqual(joined.status_code, 201)
        visible = viewer_client.get(f"/events/participants?code={self.event.code}")
        self.assertEqual(visible.status_code, 200)
        self.assertEqual(
            [item["id"] for item in visible.data["participants"]],
            [str(viewer.pk)],
        )
        for item in visible.data["participants"]:
            self.assertNotIn("email", item)
            self.assertNotIn("accountAccess", item)
            self.assertNotIn("canOrganizerEditAvailability", item)

        challenge = EmailAuthChallenge.objects.filter(
            purpose=EmailAuthChallenge.Purpose.TEMP_EVENT_ACCESS
        )
        self.assertEqual(challenge.count(), 0)
