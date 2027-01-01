from django.utils import timezone

from apps.authn.models import ContactEmail
from apps.authn.tests.support.members import create_member
from apps.mail.models import EmailDeliveryJob
from apps.scheduling.models import EventInvitation, Participant
from apps.scheduling.tests.roster_delivery.fixtures import RosterDeliveryOverviewCase


class CountsTests(RosterDeliveryOverviewCase):
    def test_overall_counts_the_whole_roster_whatever_the_filters(self):
        empty = self.roster()["overall"]
        self.assertEqual(
            empty,
            {
                "total": 0,
                "submitted": 0,
                "notSubmitted": 0,
                "included": 0,
                "excluded": 0,
                "notInvited": 0,
                "sending": 0,
                "failed": 0,
                "noEmail": 0,
                "remindable": 0,
            },
        )

        # Ada: never invited, nothing queued -> a plain send would email her.
        self.add_person("Ada", "ada@example.com")
        # Grace: her invitation is on its way.
        grace = self.add_person("Grace", "grace@example.com")
        self.add_job(self.invitation_for(grace), EmailDeliveryJob.Status.PENDING)
        # Hal: delivery gave up, so a plain send tries again.
        hal = self.add_person("Hal", "hal@example.com")
        self.add_job(self.invitation_for(hal), EmailDeliveryJob.Status.PERMANENT_FAILURE)
        # Ivy: invited and yet to answer, so a reminder would reach her.
        ivy = self.add_person("Ivy", "ivy@example.com")
        ivy_invitation = self.invitation_for(ivy)
        ivy_invitation.first_sent_at = timezone.now()
        ivy_invitation.save(update_fields=["first_sent_at", "updated_at"])
        self.add_job(ivy_invitation, EmailDeliveryJob.Status.SENT)
        # Jo: invited and already submitted, so no reminder.
        jo = self.add_person("Jo", "jo@example.com")
        jo_invitation = self.invitation_for(jo)
        jo_invitation.first_sent_at = timezone.now()
        jo_invitation.status = EventInvitation.Status.SUBMITTED
        jo_invitation.save(update_fields=["first_sent_at", "status", "updated_at"])
        Participant.objects.filter(pk=jo.pk).update(submitted=True)
        # Kim: no email of their own; the organizer enters their schedule.
        self.add_person("Kim", managed=True)
        # Lee: an account with no address at all, which no send can reach.
        lee_member = create_member("lee@example.com", "Lee", "Person")
        ContactEmail.objects.filter(member=lee_member).delete()
        lee_member.email = ""
        lee_member.save(update_fields=["email"])
        Participant.objects.create(
            event=self.event,
            member=lee_member,
            participant_name="Lee",
            availability_inperson=[0, 0],
            availability_virtual=[0, 0],
        )
        # The organizer's own row is never invited.
        joined = self.client.post(f"/events/participants?code={self.event.code}", {}, format="json")
        self.assertEqual(joined.status_code, 201, joined.data)

        expected = {
            "total": 8,
            "submitted": 1,
            "notSubmitted": 7,
            "included": 8,
            "excluded": 0,
            "notInvited": 2,
            "sending": 1,
            "failed": 1,
            "noEmail": 1,
            "remindable": 1,
        }
        self.assertEqual(self.roster()["overall"], expected)

        # A filter narrows stats and the page but not the overall block.
        filtered = self.roster("&submitted=true&search=jo")
        self.assertEqual(filtered["stats"]["total"], 1)
        self.assertEqual(filtered["overall"], expected)

        # Reminders being off does not change who a run would consider.
        self.event.reminders_enabled = False
        self.event.save(update_fields=["reminders_enabled", "updated_at"])
        self.assertEqual(self.roster()["overall"]["remindable"], 1)

        # Once Grace's email goes out she is neither sending nor uninvited.
        EmailDeliveryJob.objects.filter(invitation=self.invitation_for(grace)).update(
            status=EmailDeliveryJob.Status.SENT
        )
        grace_invitation = self.invitation_for(grace)
        grace_invitation.first_sent_at = timezone.now()
        grace_invitation.save(update_fields=["first_sent_at", "updated_at"])
        overall = self.roster()["overall"]
        self.assertEqual(overall["sending"], 0)
        self.assertEqual(overall["notInvited"], 2)
        self.assertEqual(overall["remindable"], 2)
