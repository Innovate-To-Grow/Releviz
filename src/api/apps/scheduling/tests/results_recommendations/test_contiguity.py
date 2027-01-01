from datetime import UTC, datetime
from types import SimpleNamespace

from apps.authn.tests.support.members import create_member
from apps.scheduling.models import Participant
from apps.scheduling.services.ranking.aggregation import build_event_results
from apps.scheduling.services.ranking.recommendations import (
    RECOMMENDATION_RULE_VERSION,
    build_ranked_recommendations,
)
from apps.scheduling.tests.results_recommendations.fixtures import RecommendationDomainCase


class ContiguityTests(RecommendationDomainCase):
    def test_contiguous_windows_use_each_participants_minimum_and_do_not_cross_groups(self):
        event = self.event(
            "WINDOWS",
            end_minutes=10 * 60,
            meeting_duration_minutes=30,
            day_selection_type="specific_dates",
            specific_dates=["2026-07-20", "2026-07-21"],
        )
        first = self.submit(event, [1, 0.5, 1, 1, 1, 0, 1, 1])
        second = create_member("windows-second@example.com")
        Participant.objects.create(
            event=event,
            member=second,
            participant_name=second.display_name(),
            availability_inperson=[1, 1, 0, 1, 1, 1, 1, 1],
            availability_virtual=[0] * 8,
            submitted=True,
        )

        results = build_event_results(
            event,
            now=datetime(2026, 7, 19, 12, tzinfo=UTC),
        )

        first_candidate = results["recommendations"][0]
        self.assertEqual(first_candidate["slotIndices"], [6, 7])
        self.assertEqual(first_candidate["durationMinutes"], 30)
        self.assertEqual(first_candidate["weightedAvailability"], 1.0)
        self.assertEqual(first_candidate["fullyAvailableParticipantTotal"], 2)
        first_date_window = next(
            recommendation
            for recommendation in results["recommendations"]
            if recommendation["slotIndices"] == [0, 1]
        )
        self.assertEqual(first_date_window["weightedAvailability"], 0.75)
        self.assertEqual(first_date_window["partiallyAvailableParticipantTotal"], 1)
        self.assertTrue(
            all(
                recommendation["slotIndices"] in ([0, 1], [1, 2], [2, 3], [4, 5], [5, 6], [6, 7])
                for recommendation in results["recommendations"]
            )
        )
        self.assertEqual(
            results["recommendationBasis"]["participantWindowScore"],
            "minimumAvailability",
        )
        self.assertEqual(results["recommendationBasis"]["candidateSlotTotal"], 2)
        self.assertEqual(first.event_id, event.pk)

    def test_windows_never_span_a_blocked_slot_and_still_rank_the_open_runs(self):
        event = self.event(
            "BLOCKRUNS",
            end_minutes=10 * 60 + 30,
            meeting_duration_minutes=30,
            day_selection_type="specific_dates",
            specific_dates=["2026-07-20", "2026-07-21"],
            # Day one keeps rows 1-2 and row 5 open; day two loses only its last row.
            blocked_slots={"date:2026-07-20": [0, 3, 4], "date:2026-07-21": [5]},
        )
        self.submit(event, [1, 1, 0.5, 1, 1, 1, 1, 1, 1, 1, 0.5, 1])

        results = build_event_results(
            event,
            now=datetime(2026, 7, 19, 12, tzinfo=UTC),
        )

        windows = [recommendation["slotIndices"] for recommendation in results["recommendations"]]
        # Row 5 on day one is open but too short for a two-slot window on its own.
        # Day two's 100% run tiles into [6, 7] and [8, 9]; the shifted [7, 8]
        # and [9, 10] share a slot with them, so they are not listed again.
        self.assertEqual(windows, [[6, 7], [8, 9], [1, 2]])
        self.assertTrue(all(index not in {0, 3, 4, 11} for window in windows for index in window))
        self.assertEqual(
            [
                recommendation["weightedAvailability"]
                for recommendation in results["recommendations"]
            ],
            [1.0, 1.0, 0.5],
        )
        self.assertEqual(results["blockedSlotIndices"], [0, 3, 4, 11])
        self.assertEqual(
            results["channels"]["inperson"]["unweighted"][:6], [0.0, 1.0, 0.5, 0.0, 0.0, 1.0]
        )

        fully_blocked = self.event(
            "ALLBLOCKED",
            day_selection_type="specific_dates",
            specific_dates=["2026-07-20"],
            blocked_slots={"date:2026-07-20": [0, 1]},
        )
        self.submit(fully_blocked, [1, 1])
        blocked_results = build_event_results(
            fully_blocked,
            now=datetime(2026, 7, 19, 12, tzinfo=UTC),
        )
        self.assertEqual(blocked_results["recommendations"], [])
        self.assertEqual(blocked_results["recommendationBasis"]["status"], "no_future_slots")

    def test_invalid_or_too_long_duration_has_no_candidates(self):
        invalid_event = SimpleNamespace(slot_minutes=30, meeting_duration_minutes=45)
        recommendations, basis = build_ranked_recommendations(
            invalid_event,
            classified={
                "counted": [
                    {
                        "availability": {"inperson": [1.0]},
                        "weight": 1.0,
                    }
                ],
                "unanswered": [],
                "excluded": [],
            },
            channel_results={"inperson": {"weighted": [1.0], "unweighted": [1.0]}},
        )
        self.assertEqual(recommendations, [])
        self.assertEqual(basis["status"], "invalid_duration")
        self.assertEqual(basis["ruleVersion"], RECOMMENDATION_RULE_VERSION)

        too_long = self.event(
            "TOOLONG",
            meeting_duration_minutes=60,
        )
        self.submit(too_long, [1, 1])
        results = build_event_results(
            too_long,
            now=datetime(2026, 7, 19, 12, tzinfo=UTC),
        )
        self.assertEqual(results["recommendations"], [])
        self.assertEqual(results["recommendationBasis"]["status"], "no_future_slots")
