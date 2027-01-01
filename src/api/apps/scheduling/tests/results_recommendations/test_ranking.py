from apps.scheduling.services.ranking.aggregation import build_event_results
from apps.scheduling.services.ranking.recommendations import (
    MAX_RECOMMENDATIONS,
    RECOMMENDATION_RULE_VERSION,
)
from apps.scheduling.tests.results_recommendations.fixtures import (
    BEFORE_THE_DATES,
    RecommendationDomainCase,
)


class RankingTests(RecommendationDomainCase):
    def test_windows_nobody_can_attend_never_pad_the_list(self):
        # The reported event: four real options, then only 0% windows, which
        # the old fixed top ten appended (overlapping #1 and each other).
        event = self.dated_event(
            "PADDING",
            ["2026-07-20", "2026-07-21", "2026-07-22", "2026-07-23"],
        )
        monday_10, tuesday_11, wednesday_12, thursday_9 = {2, 3}, {12, 13}, {22, 23}, {24, 25}
        for name, windows in (
            ("Ada", monday_10 | tuesday_11 | wednesday_12 | thursday_9),
            ("Ben", monday_10 | tuesday_11 | wednesday_12),
            ("Cara", monday_10 | tuesday_11),
            ("Dev", monday_10 | thursday_9),
        ):
            self.respond(event, name, inperson=self.marks(32, windows))

        results = build_event_results(event, now=BEFORE_THE_DATES)

        self.assertEqual(
            [
                (
                    recommendation["rank"],
                    recommendation["label"],
                    recommendation["weightedAvailability"],
                )
                for recommendation in results["recommendations"]
            ],
            [
                (1, "2026-07-20 10:00–11:00", 1.0),
                (2, "2026-07-21 11:00–12:00", 0.75),
                (3, "2026-07-22 12:00–13:00", 0.5),
                (4, "2026-07-23 09:00–10:00", 0.5),
            ],
        )
        basis = results["recommendationBasis"]
        self.assertEqual(basis["status"], "ready")
        self.assertEqual(basis["ruleVersion"], RECOMMENDATION_RULE_VERSION)
        self.assertEqual(basis["maximumRecommendations"], MAX_RECOMMENDATIONS)
        self.assertEqual(basis["candidateTotal"], 28)
        self.assertEqual(basis["viableWindowTotal"], 4)
        self.assertEqual(basis["qualifyingWindowTotal"], 4)
        self.assertEqual(basis["bestWeightedAvailability"], 1.0)
        self.assertEqual(basis["weightedAvailabilityFloor"], 0.5)
        self.assertIsNone(basis["nextWeightedAvailability"])
        self.assertEqual(basis["listEnd"], "noMoreWindows")
        self.assertFalse(basis["zeroWeightOnlyAvailability"])

    def test_a_long_free_stretch_tiles_into_separate_windows_above_half_the_best(self):
        event = self.dated_event("STRETCH", ["2026-07-20", "2026-07-21"])
        for name in ("Ada", "Ben", "Cara"):
            self.respond(event, name, inperson=self.marks(16, set(range(8))))
        # Dev is free all Monday morning and on Tuesday 09:00–10:00, alone.
        self.respond(event, "Dev", inperson=self.marks(16, set(range(8)) | {8, 9}))

        results = build_event_results(event, now=BEFORE_THE_DATES)

        # Seven 100% starts fit Monday; the ones shifted by half an hour share
        # a slot with a listed hour, so the list tiles the morning instead.
        self.assertEqual(
            [recommendation["slotIndices"] for recommendation in results["recommendations"]],
            [[0, 1], [2, 3], [4, 5], [6, 7]],
        )
        basis = results["recommendationBasis"]
        self.assertEqual(basis["viableWindowTotal"], 8)
        self.assertEqual(basis["qualifyingWindowTotal"], 4)
        # Tuesday suits one person in four, under half of the best.
        self.assertEqual(basis["nextWeightedAvailability"], 0.25)
        self.assertEqual(basis["listEnd"], "belowFloor")

    def test_a_weaker_shift_of_a_listed_window_is_not_reported_as_the_next_option(self):
        event = self.dated_event("SHIFTED", ["2026-07-20"], end_minutes=10 * 60 + 30)
        self.respond(event, "Ada", inperson=[1, 1, 0.5])
        self.respond(event, "Ben", inperson=[1, 1, 0])

        results = build_event_results(event, now=BEFORE_THE_DATES)

        self.assertEqual(
            [recommendation["slotIndices"] for recommendation in results["recommendations"]],
            [[0, 1]],
        )
        basis = results["recommendationBasis"]
        self.assertIsNone(basis["nextWeightedAvailability"])
        self.assertEqual(basis["listEnd"], "noMoreWindows")

    def test_exactly_half_of_the_best_is_kept_despite_float_rounding(self):
        event = self.event(
            "HALF", day_selection_type="specific_dates", specific_dates=["2026-07-20"]
        )
        self.respond(event, "Ada", inperson=[1, 0], weight=0.1)
        self.respond(event, "Ben", inperson=[1, 0], weight=0.2)
        self.respond(event, "Cara", inperson=[1, 1], weight=0.3)

        results = build_event_results(event, now=BEFORE_THE_DATES)

        # 0.3 / (0.1 + 0.2 + 0.3) is 0.49999999999999994 in floating point.
        self.assertEqual(
            [
                (recommendation["slotIndices"], recommendation["weightedAvailability"])
                for recommendation in results["recommendations"]
            ],
            [([0], 1.0), ([1], 0.5)],
        )
        self.assertEqual(results["recommendationBasis"]["listEnd"], "noMoreWindows")

    def test_the_list_stops_at_the_ceiling_and_reports_how_many_qualified(self):
        event = self.event(
            "CEILING",
            end_minutes=12 * 60 + 15,
            day_selection_type="specific_dates",
            specific_dates=["2026-07-20"],
        )
        self.respond(event, "Ada", inperson=[1] * 12 + [0.25])

        results = build_event_results(event, now=BEFORE_THE_DATES)

        self.assertEqual(
            [recommendation["rank"] for recommendation in results["recommendations"]],
            list(range(1, MAX_RECOMMENDATIONS + 1)),
        )
        self.assertEqual(
            [recommendation["slotIndex"] for recommendation in results["recommendations"]],
            list(range(MAX_RECOMMENDATIONS)),
        )
        basis = results["recommendationBasis"]
        self.assertEqual(basis["qualifyingWindowTotal"], 12)
        self.assertEqual(basis["listEnd"], "limit")
        # The next option is #11 (100%), not the 25% slot under the floor.
        self.assertIsNone(basis["nextWeightedAvailability"])
