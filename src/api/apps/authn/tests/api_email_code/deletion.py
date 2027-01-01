from django.core.cache import cache
from rest_framework.test import APITestCase

from apps.authn.models import ContactEmail, Member
from apps.scheduling.models import Event, Participant, UserEvent


class EmailCodeDeleteAccountCase(APITestCase):
    # noinspection PyPep8Naming,PyAttributeOutsideInit
    def setUp(self):
        cache.clear()
        self.member = Member.objects.create_user(
            password="StrongPass123!",
            first_name="Delete",
            last_name="Me",
            is_active=True,
        )
        self.primary_email = ContactEmail.objects.create(
            member=self.member,
            email_address="delete-me@example.com",
            email_type="primary",
            verified=True,
        )
        organizer = Member.objects.create_user(password="OrganizerPass123!", is_active=True)
        self.event = Event.objects.create(
            code="DELETE1",
            name="Deletion cascade",
            organizer=organizer,
            days=[1],
            start_minutes=9 * 60,
            end_minutes=10 * 60,
        )
        self.user_event = UserEvent.objects.create(
            member=self.member,
            event=self.event,
            role="participant",
        )
        self.participant = Participant.objects.create(
            member=self.member,
            event=self.event,
            participant_name="Delete Me",
            availability_inperson=[1, 1],
            availability_virtual=[1, 1],
            submitted=True,
        )
        self.client.force_authenticate(user=self.member)
