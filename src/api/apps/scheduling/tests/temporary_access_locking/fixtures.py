import hashlib
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta

from django.contrib.auth import get_user_model
from django.db import connections, transaction
from django.test import TransactionTestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.authn.tests.support.members import create_member
from apps.scheduling.models import Event, EventInvitation, Participant, TemporaryEventSession


class TemporaryScheduleLockOrderCase(TransactionTestCase):
    def setUp(self):
        super().setUp()
        self.organizer = create_member("lock-owner@example.com", "Lock", "Owner")
        self.temporary = create_member(
            "lock-temp@example.com",
            "Lock",
            "Temporary",
            access_level="temporary",
            contact_verified=False,
        )
        self.temporary.set_unusable_password()
        self.temporary.save(update_fields=["password"])
        self.event = Event.objects.create(
            code="TMPLOCK1",
            name="Temporary lock order",
            organizer=self.organizer,
            status=Event.Status.ACTIVE,
            opened_at=timezone.now(),
            days=[1],
            start_minutes=9 * 60,
            end_minutes=10 * 60,
        )
        self.participant = Participant.objects.create(
            event=self.event,
            member=self.temporary,
            participant_name="Lock Temporary",
            availability_inperson=[0, 0],
            availability_virtual=[0, 0],
        )
        self.invitation = EventInvitation.objects.create(
            event=self.event,
            member=self.temporary,
            invited_by=self.organizer,
            email="lock-temp@example.com",
            first_sent_at=timezone.now(),
            last_sent_at=timezone.now(),
        )
        self.secret = "temporary-lock-secret"
        self.session = TemporaryEventSession.objects.create(
            member=self.temporary,
            participant=self.participant,
            invitation=self.invitation,
            secret_hash=hashlib.sha256(self.secret.encode()).hexdigest(),
            expires_at=timezone.now() + timedelta(days=7),
        )

    def run_while_member_row_is_locked(self, callback, member=None):
        def worker():
            worker_connection = connections["default"]
            try:
                with worker_connection.cursor() as cursor:
                    cursor.execute("SET lock_timeout = '750ms'")
                return callback()
            finally:
                worker_connection.close()

        Member = get_user_model()
        with transaction.atomic():
            Member.objects.select_for_update().get(pk=(member or self.temporary).pk)
            with ThreadPoolExecutor(max_workers=1) as executor:
                return executor.submit(worker).result(timeout=5)

    def unclaimed_full_account(self):
        """An organizer-added full account: linked invitation, no claim yet."""

        full = create_member("lock-full@example.com", "Lock", "Full")
        participant = Participant.objects.create(
            event=self.event,
            member=full,
            participant_name="Lock Full",
            availability_inperson=[0, 0],
            availability_virtual=[0, 0],
        )
        EventInvitation.objects.create(
            event=self.event,
            member=full,
            invited_by=self.organizer,
            email="lock-full@example.com",
        )
        return full, participant

    def put_schedule(self, user, member, participant, availability):
        client = APIClient()
        client.force_authenticate(user=user)
        return client.put(
            f"/events/participants/update?code={self.event.code}&participantId={member.pk}",
            {
                "availabilityInperson": availability,
                "submitted": 0,
                "expectedVersion": participant.version,
            },
            format="json",
        )
