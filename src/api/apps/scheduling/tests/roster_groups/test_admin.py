from unittest.mock import patch

from django.contrib import admin
from django.contrib.auth.models import Group, Permission
from django.test import RequestFactory
from unfold.admin import ModelAdmin as UnfoldModelAdmin

from apps.authn.models import Member
from apps.scheduling.admin.participants import (
    ParticipantAdmin,
    ParticipantGroupAdmin,
    ParticipantGroupAdminForm,
)
from apps.scheduling.models import Participant, ParticipantGroup
from apps.scheduling.tests.roster_groups.fixtures import RosterGroupTestCase


class ParticipantGroupAdminTests(RosterGroupTestCase):
    def test_group_names_joins_memberships(self):
        participant_admin = admin.site._registry[Participant]
        self.assertIsInstance(participant_admin, ParticipantAdmin)
        pair = self.add_participant("Pair", groups=["beta", "Alpha"])
        alone = self.add_participant("Alone", all_groups=True)

        self.assertEqual(participant_admin.group_names(pair), "Alpha; beta")
        self.assertEqual(participant_admin.group_names(alone), "")

    def test_member_count(self):
        group_admin = admin.site._registry[ParticipantGroup]
        self.assertIsInstance(group_admin, ParticipantGroupAdmin)
        self.add_participant("One", groups=["Alpha"])
        self.add_participant("Two", groups=["Alpha", "Beta"])
        self.add_participant("Everywhere", all_groups=True)

        alpha = ParticipantGroup.objects.get(event=self.event, name="Alpha")
        beta = ParticipantGroup.objects.get(event=self.event, name="Beta")
        empty = ParticipantGroup.objects.create(event=self.event, name="Empty")
        # Explicit memberships only; the ALL flag is not a through row.
        self.assertEqual(group_admin.member_count(alpha), 2)
        self.assertEqual(group_admin.member_count(beta), 1)
        self.assertEqual(group_admin.member_count(empty), 0)

    def test_admin_form_applies_the_cell_grammar(self):
        group_admin = admin.site._registry[ParticipantGroup]
        self.assertIs(group_admin.form, ParticipantGroupAdminForm)

        for name, message in [
            ("Faculty, Staff", "Group names cannot contain ; or ,."),
            ("Faculty; Staff", "Group names cannot contain ; or ,."),
            ("all", "ALL is reserved for every group."),
        ]:
            form = ParticipantGroupAdminForm(data={"event": self.event.pk, "name": name})
            self.assertFalse(form.is_valid(), name)
            self.assertEqual(form.errors["name"], [message])

        form = ParticipantGroupAdminForm(data={"event": self.event.pk, "name": "  Faculty "})
        self.assertTrue(form.is_valid(), form.errors)
        self.assertEqual(form.cleaned_data["name"], "Faculty")

    def test_get_queryset_prefetches_groups(self):
        participant_admin = ParticipantAdmin(Participant, admin.site)
        superuser = Member.objects.create_superuser(
            password="AdminPass123!", first_name="Site", last_name="Admin"
        )
        one = self.add_participant("One", groups=["Alpha", "Beta"])
        two = self.add_participant("Two")
        request = RequestFactory().get("/admin/scheduling/participant/")
        request.user = superuser

        queryset = participant_admin.get_queryset(request)

        self.assertEqual(set(queryset.values_list("pk", flat=True)), {one.pk, two.pk})
        # One query for the rows and one for the prefetched memberships.
        with self.assertNumQueries(2):
            names = [participant_admin.group_names(row) for row in queryset]
        self.assertEqual(sorted(names), ["", "Alpha; Beta"])

    def admin_request(self, path, user):
        request = RequestFactory().get(path)
        request.user = user
        return request

    def superuser(self):
        return Member.objects.create_superuser(
            password="AdminPass123!", first_name="Site", last_name="Admin"
        )

    def test_get_form_remembers_the_participant_and_scopes_the_groups_field(self):
        participant_admin = ParticipantAdmin(Participant, admin.site)
        other_event = self.create_event("GROUPS02", "Other event")
        local = ParticipantGroup.objects.create(event=self.event, name="Local")
        ParticipantGroup.objects.create(event=other_event, name="Foreign")
        one = self.add_participant("One", groups=["Local"])
        user = self.superuser()

        change_request = self.admin_request(f"/admin/scheduling/participant/{one.pk}/change/", user)
        change_form = participant_admin.get_form(change_request, one, change=True)

        self.assertIs(change_request._participant_admin_obj, one)
        self.assertEqual(list(change_form.base_fields["groups"].queryset), [local])

        # The add form has no participant yet, so no event to draw groups from.
        add_request = self.admin_request("/admin/scheduling/participant/add/", user)
        add_form = participant_admin.get_form(add_request)

        self.assertIsNone(add_request._participant_admin_obj)
        self.assertEqual(list(add_form.base_fields["groups"].queryset), [])

    def test_formfield_for_manytomany_limits_groups_to_the_participants_event(self):
        participant_admin = ParticipantAdmin(Participant, admin.site)
        other_event = self.create_event("GROUPS02", "Other event")
        local = ParticipantGroup.objects.create(event=self.event, name="Local")
        also_local = ParticipantGroup.objects.create(event=self.event, name="Also local")
        ParticipantGroup.objects.create(event=other_event, name="Foreign")
        one = self.add_participant("One")
        abroad = self.add_participant("Abroad", event=other_event)
        groups_field = Participant._meta.get_field("groups")
        request = self.admin_request("/admin/scheduling/participant/add/", self.superuser())

        request._participant_admin_obj = one
        formfield = participant_admin.formfield_for_manytomany(groups_field, request)
        self.assertEqual(list(formfield.queryset), [also_local, local])

        request._participant_admin_obj = abroad
        formfield = participant_admin.formfield_for_manytomany(groups_field, request)
        self.assertEqual([group.name for group in formfield.queryset], ["Foreign"])

        # No participant (the add form) and a request that never went through
        # get_form both offer nothing rather than every event's groups.
        request._participant_admin_obj = None
        formfield = participant_admin.formfield_for_manytomany(groups_field, request)
        self.assertEqual(list(formfield.queryset), [])
        bare = self.admin_request("/admin/scheduling/participant/add/", request.user)
        formfield = participant_admin.formfield_for_manytomany(groups_field, bare)
        self.assertEqual(list(formfield.queryset), [])

    def test_formfield_for_manytomany_leaves_other_fields_alone(self):
        participant_admin = ParticipantAdmin(Participant, admin.site)
        one = self.add_participant("One", groups=["Local"])
        request = self.admin_request("/admin/scheduling/participant/add/", self.superuser())
        request._participant_admin_obj = one
        permissions = Group._meta.get_field("permissions")

        formfield = participant_admin.formfield_for_manytomany(permissions, request)

        self.assertIs(formfield.queryset.model, Permission)
        self.assertEqual(formfield.queryset.count(), Permission.objects.count())
        self.assertGreater(formfield.queryset.count(), 0)

        # The call reaches the base admin with its arguments untouched.
        with patch.object(UnfoldModelAdmin, "formfield_for_manytomany") as base:
            result = participant_admin.formfield_for_manytomany(
                permissions, request, widget="custom"
            )
        self.assertIs(result, base.return_value)
        base.assert_called_once_with(permissions, request, widget="custom")

        with patch.object(UnfoldModelAdmin, "formfield_for_manytomany") as base:
            participant_admin.formfield_for_manytomany(
                Participant._meta.get_field("groups"), request
            )
        _args, kwargs = base.call_args
        self.assertEqual([group.name for group in kwargs["queryset"]], ["Local"])
