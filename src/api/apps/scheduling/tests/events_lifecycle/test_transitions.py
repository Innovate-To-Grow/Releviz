from datetime import timedelta

from django.test import TestCase
from django.utils import timezone

from apps.authn.tests.support.members import create_member
from apps.scheduling.models import Event
from apps.scheduling.services.events.lifecycle import (
    LifecycleError,
    response_write_error,
    transition_event,
)


class LifecycleDomainTests(TestCase):
    def setUp(self):
        self.organizer = create_member("lifecycle-domain@example.com")
        self.now = timezone.now()

    def event(self, *, code, status=Event.Status.ACTIVE, deadline=None):
        return Event.objects.create(
            code=code,
            name=code,
            organizer=self.organizer,
            status=status,
            response_deadline=deadline,
            opened_at=self.now if status == Event.Status.ACTIVE else None,
        )

    def test_response_write_rules(self):
        event = self.event(code="WRITEOK")
        self.assertIsNone(response_write_error(event, now=self.now))
        event.response_deadline = self.now + timedelta(minutes=1)
        self.assertIsNone(response_write_error(event, now=self.now))
        event.response_deadline = self.now
        self.assertEqual(
            response_write_error(event, now=self.now),
            "The response deadline has passed.",
        )
        event.status = Event.Status.CLOSED
        self.assertEqual(
            response_write_error(event, now=self.now),
            "Responses cannot change while the event is closed.",
        )

    def test_legal_transitions_timestamps_deadlines_and_errors(self):
        active = self.event(code="ACTIVE")
        future = self.now + timedelta(days=1)
        changed = transition_event(
            active,
            Event.Status.ACTIVE,
            response_deadline=future,
            now=self.now,
        )
        self.assertEqual(active.status, Event.Status.ACTIVE)
        self.assertEqual(active.version, 2)
        self.assertEqual(active.opened_at, self.now)
        self.assertIn("response_deadline", changed)

        self.assertEqual(
            transition_event(
                active,
                Event.Status.ACTIVE,
                response_deadline=future,
                now=self.now,
            ),
            set(),
        )
        changed = transition_event(
            active,
            Event.Status.ACTIVE,
            response_deadline=None,
            now=self.now,
        )
        self.assertEqual(changed, {"response_deadline", "updated_at", "version"})

        changed = transition_event(
            active,
            Event.Status.CLOSED,
            response_deadline=None,
            now=self.now,
        )
        self.assertEqual(active.closed_at, self.now)
        self.assertIn("closed_at", changed)

        active.finalized_at = self.now
        active.archived_at = self.now
        changed = transition_event(
            active,
            Event.Status.ACTIVE,
            response_deadline=future,
            now=self.now + timedelta(minutes=1),
        )
        self.assertIsNone(active.finalized_at)
        self.assertIsNone(active.closed_at)
        self.assertIsNone(active.archived_at)
        self.assertIn("opened_at", changed)

        changed = transition_event(
            active,
            Event.Status.ARCHIVED,
            response_deadline=future,
            now=self.now,
        )
        self.assertEqual(active.archived_at, self.now)
        self.assertIn("archived_at", changed)
        transition_event(
            active,
            Event.Status.ACTIVE,
            response_deadline=future,
            now=self.now,
        )

        finalized = self.event(code="WASFINAL", status=Event.Status.FINALIZED)
        with self.assertRaisesMessage(LifecycleError, "Cannot transition"):
            transition_event(
                finalized,
                Event.Status.CLOSED,
                response_deadline=None,
                now=self.now,
            )
        transition_event(
            finalized,
            Event.Status.ACTIVE,
            response_deadline=future,
            now=self.now,
        )
        self.assertEqual(finalized.status, Event.Status.ACTIVE)

        # A finished meeting can be put away without cancelling it.
        finished = self.event(code="ARCHFINAL", status=Event.Status.FINALIZED)
        changed = transition_event(
            finished,
            Event.Status.ARCHIVED,
            response_deadline=None,
            now=self.now,
        )
        self.assertEqual(finished.status, Event.Status.ARCHIVED)
        self.assertEqual(finished.archived_at, self.now)
        self.assertIn("archived_at", changed)

        with self.assertRaisesMessage(LifecycleError, "Invalid event status"):
            transition_event(active, "unknown", response_deadline=future, now=self.now)
        with self.assertRaisesMessage(LifecycleError, "Confirm a final meeting time"):
            transition_event(
                active,
                Event.Status.FINALIZED,
                response_deadline=future,
                now=self.now,
            )
        with self.assertRaisesMessage(LifecycleError, "Invalid event status"):
            transition_event(
                active,
                "draft",
                response_deadline=future,
                now=self.now,
            )
        closed = self.event(code="PASTOPEN", status=Event.Status.CLOSED)
        with self.assertRaisesMessage(LifecycleError, "future response deadline"):
            transition_event(
                closed,
                Event.Status.ACTIVE,
                response_deadline=self.now,
                now=self.now,
            )
