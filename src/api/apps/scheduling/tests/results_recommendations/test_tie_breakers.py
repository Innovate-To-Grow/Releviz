from apps.scheduling.models import Participant
from apps.scheduling.services.ranking.aggregation import build_event_results
from apps.scheduling.services.ranking.recommendations import RECOMMENDATION_RULE_VERSION
from apps.scheduling.tests.results_recommendations.fixtures import (
    BEFORE_THE_DATES,
    RecommendationDomainCase,
)


class TieBreakersTests(RecommendationDomainCase):
    def test_exact_ties_fall_to_the_earlier_time_whatever_the_float_noise(self):
        event = self.dated_event("FLOATTIE", ["2026-07-20"], end_minutes=11 * 60)
        # 0.1 + 0.2 of the weight is 0.30000000000000004 in floating point,
        # a hair above Ada's 0.3, yet both windows are exactly 50%.
        self.respond(event, "Ada", inperson=[1, 1, 0, 0], weight=0.3)
        self.respond(event, "Zoe", inperson=[1, 1, 0, 0], weight=0)
        self.respond(event, "Quinn", inperson=[0, 1, 1, 0], weight=0.1)
        self.respond(event, "Quincy", inperson=[0, 1, 1, 0], weight=0.2)

        results = build_event_results(event, now=BEFORE_THE_DATES)

        self.assertEqual(
            [
                (recommendation["label"], recommendation["weightedAvailability"])
                for recommendation in results["recommendations"]
            ],
            [("2026-07-20 09:00–10:00", 0.5)],
        )

    def test_the_same_time_is_listed_once_per_channel_in_mixed_mode(self):
        event = self.event(
            "MIXEDSAME",
            mode="mixed",
            day_selection_type="specific_dates",
            specific_dates=["2026-07-20"],
        )
        self.respond(event, "Ada", inperson=[1, 0], virtual=[1, 0.25])

        results = build_event_results(event, now=BEFORE_THE_DATES)

        self.assertEqual(
            [
                (recommendation["channel"], recommendation["slotIndices"])
                for recommendation in results["recommendations"]
            ],
            [("inperson", [0]), ("virtual", [0])],
        )
        # The floor is shared by both channels: virtual at 09:15 (25%) is out.
        self.assertEqual(results["recommendationBasis"]["nextWeightedAvailability"], 0.25)

    def test_weight_zero_availability_alone_never_makes_a_window_viable(self):
        event = self.event(
            "ZEROONLY", day_selection_type="specific_dates", specific_dates=["2026-07-20"]
        )
        self.respond(event, "Ada", inperson=[0, 0], weight=1)
        optional = self.respond(event, "Ben", inperson=[0, 1], weight=0)

        results = build_event_results(event, now=BEFORE_THE_DATES)

        self.assertEqual(results["recommendations"], [])
        basis = results["recommendationBasis"]
        self.assertEqual(basis["status"], "no_viable_windows")
        self.assertTrue(basis["zeroWeightOnlyAvailability"])
        self.assertEqual(basis["candidateTotal"], 2)
        self.assertEqual(basis["viableWindowTotal"], 0)
        self.assertIsNone(basis["listEnd"])
        self.assertEqual(basis["ruleVersion"], RECOMMENDATION_RULE_VERSION)

        optional.availability_inperson = [0, 0]
        optional.save(update_fields=["availability_inperson"])
        nobody = build_event_results(event, now=BEFORE_THE_DATES)["recommendationBasis"]
        self.assertEqual(nobody["status"], "no_viable_windows")
        self.assertFalse(nobody["zeroWeightOnlyAvailability"])

        Participant.objects.filter(event=event, participant_name="Ada").delete()
        weightless = build_event_results(event, now=BEFORE_THE_DATES)
        self.assertEqual(weightless["recommendations"], [])
        self.assertEqual(weightless["recommendationBasis"]["status"], "no_weighted_responses")
