from datetime import UTC, datetime

from apps.scheduling.models import Weight
from apps.scheduling.services.ranking.aggregation import build_event_results
from apps.scheduling.tests.results_aggregation.fixtures import AggregationDomainCase


class OfficialResultsTests(AggregationDomainCase):
    def test_official_results_exclude_unsubmitted_hidden_excluded_and_invalid_responses(self):
        weighted = self.add_participant(
            "required@example.com",
            inperson=(1, 0),
            virtual=(0.5, 1),
            submitted=True,
        )
        other = self.add_participant(
            "other@example.com",
            inperson=(0, 1),
            virtual=(1, 0.5),
            submitted=True,
        )
        unanswered = self.add_participant("unanswered@example.com")
        hidden = self.add_participant(
            "hidden@example.com",
            inperson=(1, 1),
            virtual=(1, 1),
            submitted=True,
            hidden=True,
        )
        excluded = self.add_participant(
            "excluded@example.com",
            inperson=(1, 1),
            virtual=(1, 1),
            submitted=True,
        )
        invalid = self.add_participant(
            "invalid@example.com",
            inperson=(1,),
            virtual=(1, 1),
            submitted=True,
        )
        Weight.objects.create(
            event=self.event,
            participant=weighted,
            weight=0.5,
        )
        Weight.objects.create(event=self.event, participant=other, weight=1.0)
        Weight.objects.create(
            event=self.event,
            participant=unanswered,
        )
        Weight.objects.create(
            event=self.event,
            participant=hidden,
            weight=1.0,
        )
        Weight.objects.create(
            event=self.event,
            participant=excluded,
            included=False,
        )
        Weight.objects.create(
            event=self.event,
            participant=invalid,
        )

        results = build_event_results(
            self.event,
            now=datetime(2026, 7, 16, 12, tzinfo=UTC),
        )

        self.assertEqual(results["countedResponseTotal"], 2)
        self.assertEqual(results["unansweredParticipantTotal"], 1)
        self.assertEqual(results["excludedParticipantTotal"], 3)
        self.assertEqual(
            results["exclusionReasons"],
            {"hidden": 1, "organizerExcluded": 1, "invalidResponse": 1},
        )
        self.assertEqual(results["calculationBasis"]["unweighted"], {"participantTotal": 2})
        self.assertEqual(
            results["calculationBasis"]["weighted"],
            {"participantTotal": 2, "totalWeight": 1.5},
        )
        self.assertEqual(results["channels"]["inperson"]["unweighted"], [0.5, 0.5])
        self.assertEqual(results["channels"]["inperson"]["weighted"], [0.3333, 0.6667])
        self.assertEqual(results["channels"]["virtual"]["unweighted"], [0.75, 0.75])
        self.assertEqual(results["channels"]["virtual"]["weighted"], [0.8333, 0.6667])
        self.assertNotIn("requiredParticipantConflicts", results)
        self.assertEqual(
            [
                (
                    recommendation["rank"],
                    recommendation["channel"],
                    recommendation["slotIndex"],
                    recommendation["weightedAvailability"],
                )
                for recommendation in results["recommendations"]
            ],
            [
                (1, "virtual", 0, 0.8333),
                (2, "virtual", 1, 0.6667),
                (3, "inperson", 1, 0.6667),
            ],
        )
        # In person at 09:00 (33%) is under half of the best window (83%).
        self.assertEqual(results["recommendationBasis"]["listEnd"], "belowFloor")
        self.assertEqual(results["recommendationBasis"]["nextWeightedAvailability"], 0.3333)
        self.assertEqual(
            results["recommendations"][0],
            {
                "channel": "virtual",
                "slotIndex": 0,
                "endSlotIndex": 0,
                "slotIndices": [0],
                "durationMinutes": 15,
                "groupKey": "date:2026-07-20",
                "groupLabel": "2026-07-20",
                "weekday": None,
                "date": "2026-07-20",
                "localStart": "09:00",
                "localEnd": "09:15",
                "startDayOffset": 0,
                "endDayOffset": 0,
                "suggestedStartsAt": "2026-07-20T09:00:00+00:00",
                "suggestedEndsAt": "2026-07-20T09:15:00+00:00",
                "label": "2026-07-20 09:00–09:15",
                "weightedAvailability": 0.8333,
                "unweightedAvailability": 0.75,
                "fullyAvailableParticipantTotal": 1,
                "partiallyAvailableParticipantTotal": 1,
                "unavailableParticipantTotal": 0,
                "rank": 1,
            },
        )
        self.assertEqual(results["recommendationBasis"]["status"], "ready")
        self.assertEqual(
            results["recommendationBasis"]["order"][0],
            "highestWeightedAvailability",
        )
        self.assertEqual(results["blockedSlotIndices"], [])
