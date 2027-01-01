from unittest.mock import patch

from django.db import IntegrityError

from apps.scheduling.models import ParticipantGroup
from apps.scheduling.services.roster_groups import create_group, ensure_groups, rename_group
from apps.scheduling.services.roster_groups.definitions import _create_group
from apps.scheduling.services.roster_imports import RosterImportError
from apps.scheduling.tests.roster_groups.fixtures import RosterGroupTestCase


class CreationTests(RosterGroupTestCase):
    def test_rename_group_with_the_identical_name_leaves_the_row_alone(self):
        staff = ParticipantGroup.objects.create(event=self.event, name="Staff")
        stamp = staff.updated_at

        for name in ["Staff", "  Staff  "]:
            with self.subTest(name=name):
                renamed = rename_group(group=staff, name=name)
                self.assertIs(renamed, staff)
                self.assertEqual(renamed.name, "Staff")
        staff.refresh_from_db()
        self.assertEqual(staff.updated_at, stamp)

        renamed = rename_group(group=staff, name="Team")
        self.assertIs(renamed, staff)
        staff.refresh_from_db()
        self.assertEqual(staff.name, "Team")
        self.assertGreater(staff.updated_at, stamp)

    def test_ensure_groups_reuses_case_variants(self):
        faculty = ParticipantGroup.objects.create(event=self.event, name="Faculty")

        groups = ensure_groups(
            event=self.event, names=["faculty", " FACULTY ", "Students", "students"]
        )

        self.assertEqual([group.pk for group in groups[:2]], [faculty.pk, faculty.pk])
        self.assertEqual(groups[2].name, "Students")
        self.assertEqual(groups[3].pk, groups[2].pk)
        self.assertEqual(ParticipantGroup.objects.filter(event=self.event).count(), 2)
        self.assertEqual(ensure_groups(event=self.event, names=[]), [])

        with self.assertRaises(RosterImportError) as raised:
            ensure_groups(event=self.event, names=["Fine", "ALL"])
        self.assertEqual(str(raised.exception), "ALL is reserved for every group.")
        # The whole batch rolls back when one name is invalid.
        self.assertEqual(ParticipantGroup.objects.filter(event=self.event).count(), 2)

    def test_ensure_groups_falls_back_to_the_database_lookup(self):
        # The Python-side key misses the row (the database folds case
        # differently), so the LOWER() lookup has to find it instead.
        staff = ParticipantGroup.objects.create(event=self.event, name="Staff")

        with patch(
            "apps.scheduling.services.roster_groups.definitions._find_group", return_value=staff
        ) as find_group:
            groups = ensure_groups(event=self.event, names=["Team", " team "])

        find_group.assert_called_once_with(self.event, "Team")
        self.assertEqual(groups, [staff, staff])
        self.assertEqual(ParticipantGroup.objects.filter(event=self.event).count(), 1)

    def test_create_group_helper_returns_the_row_that_won_the_insert(self):
        staff = ParticipantGroup.objects.create(event=self.event, name="Staff")

        with patch(
            "apps.scheduling.models.ParticipantGroup.objects.create",
            side_effect=IntegrityError("one_group_name_per_event"),
        ) as create:
            group, created = _create_group(self.event, "STAFF")

        create.assert_called_once_with(event=self.event, name="STAFF")
        self.assertEqual((group, created), (staff, False))
        self.assertEqual(ParticipantGroup.objects.filter(event=self.event).count(), 1)

    def test_create_group_helper_survives_a_real_constraint_violation(self):
        staff = ParticipantGroup.objects.create(event=self.event, name="Staff")

        self.assertEqual(_create_group(self.event, "staff"), (staff, False))

        # The savepoint kept the surrounding transaction usable.
        team, created = _create_group(self.event, "Team")
        self.assertTrue(created)
        self.assertEqual(team.name, "Team")
        self.assertEqual(
            list(ParticipantGroup.objects.filter(event=self.event).values_list("name", flat=True)),
            ["Staff", "Team"],
        )

    def test_create_group_helper_re_raises_when_no_row_owns_the_name(self):
        with patch(
            "apps.scheduling.models.ParticipantGroup.objects.create",
            side_effect=IntegrityError("participant_group_event_fk"),
        ):
            with self.assertRaises(IntegrityError):
                _create_group(self.event, "Nobody")
        self.assertFalse(ParticipantGroup.objects.filter(event=self.event).exists())

    def test_create_group_refuses_a_row_that_appeared_during_the_insert(self):
        # A concurrent writer's row that the pre-insert lookup could not see.
        staff = ParticipantGroup.objects.create(event=self.event, name="Staff")

        with patch(
            "apps.scheduling.services.roster_groups.definitions._create_group",
            return_value=(staff, False),
        ) as helper:
            with self.assertRaises(RosterImportError) as raised:
                create_group(event=self.event, name="Team")

        helper.assert_called_once_with(self.event, "Team")
        self.assertEqual(str(raised.exception), "A group named Staff already exists.")
        self.assertEqual(raised.exception.status_code, 409)
        self.assertFalse(ParticipantGroup.objects.filter(event=self.event, name="Team").exists())

        # The same race through the real constraint: the first lookup misses,
        # the insert collides, and the second lookup names the winner.
        with patch(
            "apps.scheduling.services.roster_groups.definitions._find_group",
            side_effect=[None, staff],
        ):
            with self.assertRaises(RosterImportError) as raised:
                create_group(event=self.event, name="staff")
        self.assertEqual(str(raised.exception), "A group named Staff already exists.")
        self.assertEqual(raised.exception.status_code, 409)
        self.assertEqual(ParticipantGroup.objects.filter(event=self.event).count(), 1)

    def test_rename_group_refuses_a_clash_the_database_catches(self):
        staff = ParticipantGroup.objects.create(event=self.event, name="Staff")
        one = self.add_participant("One", groups=["Staff"])

        with patch(
            "apps.scheduling.models.ParticipantGroup.save",
            side_effect=IntegrityError("one_group_name_per_event"),
        ):
            with self.assertRaises(RosterImportError) as raised:
                rename_group(group=staff, name="Team")

        self.assertEqual(str(raised.exception), "A group named Team already exists.")
        self.assertEqual(raised.exception.status_code, 409)
        # The in-memory name is restored, and nobody's version moved.
        self.assertEqual(staff.name, "Staff")
        staff.refresh_from_db()
        self.assertEqual(staff.name, "Staff")
        self.assertEqual(self.versions(one), (1,))

        # A real collision names the row that owns the spelling.
        team = ParticipantGroup.objects.create(event=self.event, name="TEAM")
        with patch(
            "apps.scheduling.services.roster_groups.definitions._find_group",
            side_effect=[None, team],
        ):
            with self.assertRaises(RosterImportError) as raised:
                rename_group(group=staff, name="team")
        self.assertEqual(str(raised.exception), "A group named TEAM already exists.")
        self.assertEqual(raised.exception.status_code, 409)
        self.assertEqual(staff.name, "Staff")
        self.assertEqual(
            list(ParticipantGroup.objects.filter(event=self.event).values_list("name", flat=True)),
            ["Staff", "TEAM"],
        )
        self.assertEqual(self.versions(one), (1,))
