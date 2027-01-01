from datetime import UTC, datetime

from apps.authn.tests.support.members import create_member
from apps.scheduling.models import Event, Participant, Weight
from apps.scheduling.services.ranking.aggregation import (
    build_event_results,
    parse_availability,
    participant_availability,
    participant_has_valid_submission,
    result_channels,
)
from apps.scheduling.tests.results_aggregation.fixtures import AggregationDomainCase


class SlotsTests(AggregationDomainCase):
    def test_blocked_slots_are_zeroed_in_every_channel_and_listed(self):
        self.event.blocked_slots = {"date:2026-07-21": [0]}
        self.event.save(update_fields=["blocked_slots"])
        # Stale marks on the blocked slot stay stored but never count.
        self.add_participant(
            "blocked-full@example.com",
            inperson=(1, 1),
            virtual=(0.5, 1),
            submitted=True,
        )
        weighted = self.add_participant(
            "blocked-weighted@example.com",
            inperson=(0, 1),
            virtual=(1, 1),
            submitted=True,
        )
        Weight.objects.create(event=self.event, participant=weighted, weight=0.5)

        results = build_event_results(
            self.event,
            now=datetime(2026, 7, 16, 12, tzinfo=UTC),
        )

        self.assertEqual(results["slotCount"], 2)
        self.assertEqual(results["blockedSlotIndices"], [1])
        self.assertEqual(results["channels"]["inperson"]["unweighted"], [0.5, 0.0])
        self.assertEqual(results["channels"]["inperson"]["weighted"], [0.6667, 0.0])
        self.assertEqual(results["channels"]["virtual"]["unweighted"], [0.75, 0.0])
        self.assertEqual(results["channels"]["virtual"]["weighted"], [0.6667, 0.0])
        self.assertEqual(
            [
                (recommendation["channel"], recommendation["slotIndices"])
                for recommendation in results["recommendations"]
            ],
            [("virtual", [0]), ("inperson", [0])],
        )

        # Arrays keep their full length before anyone answers.
        Participant.objects.filter(event=self.event).delete()
        empty = build_event_results(self.event)
        self.assertEqual(empty["blockedSlotIndices"], [1])
        self.assertEqual(empty["channels"]["inperson"]["unweighted"], [0.0, 0.0])
        self.assertEqual(empty["channels"]["virtual"]["weighted"], [0.0, 0.0])

    def test_channel_parsing_validity_and_empty_or_zero_weight_results(self):
        inperson_event = Event.objects.create(
            code="INPERSON",
            name="In person",
            organizer=self.organizer,
            mode="inperson",
            start_minutes=9 * 60,
            end_minutes=10 * 60 + 45,
            slot_minutes=15,
            days=[1],
        )
        virtual_event = Event.objects.create(
            code="VIRTUAL",
            name="Virtual",
            organizer=self.organizer,
            mode="virtual",
            start_minutes=9 * 60,
            end_minutes=10 * 60 + 45,
            slot_minutes=15,
            days=[1],
        )
        self.assertEqual(result_channels(inperson_event), ("inperson",))
        self.assertEqual(result_channels(virtual_event), ("virtual",))
        self.assertEqual(result_channels(self.event), ("inperson", "virtual"))

        self.assertEqual(parse_availability([0.25, 0.75], 2), [0.25, 0.75])
        for value, length in [
            ("[0, 1]", 2),
            ("[bad", 2),
            (object(), 2),
            ({"slot": 1}, 2),
            ([1], 2),
            ([True, 0], 2),
            (["1", 0], 2),
            ([-0.1, 0], 2),
            ([1.1, 0], 2),
        ]:
            with self.subTest(value=value):
                self.assertIsNone(parse_availability(value, length))

        member = create_member("zero-weight@example.com")
        participant = Participant.objects.create(
            event=virtual_event,
            member=member,
            participant_name="Zero",
            availability_inperson=[0] * 7,
            availability_virtual=[1] * 7,
            submitted=True,
        )
        Weight.objects.create(
            event=virtual_event,
            participant=participant,
            weight=0,
        )
        results = build_event_results(virtual_event)
        self.assertEqual(results["channels"]["virtual"]["unweighted"], [1.0] * 7)
        self.assertEqual(results["channels"]["virtual"]["weighted"], [0.0] * 7)
        self.assertEqual(
            results["calculationBasis"]["weighted"],
            {"participantTotal": 0, "totalWeight": 0.0},
        )
        self.assertTrue(participant_has_valid_submission(participant, virtual_event))

        participant.submitted = False
        self.assertFalse(participant_has_valid_submission(participant, virtual_event))
        participant.submitted = True
        participant.availability_virtual = "[1]"
        self.assertIsNone(participant_availability(participant, virtual_event))
        self.assertFalse(participant_has_valid_submission(participant, virtual_event))

        empty_results = build_event_results(inperson_event)
        self.assertEqual(empty_results["countedResponseTotal"], 0)
        self.assertEqual(empty_results["channels"]["inperson"]["unweighted"], [0.0] * 7)
        self.assertEqual(empty_results["channels"]["inperson"]["weighted"], [0.0] * 7)
        self.assertEqual(empty_results["recommendations"], [])
        self.assertEqual(
            empty_results["recommendationBasis"]["status"],
            "waiting_for_submissions",
        )
