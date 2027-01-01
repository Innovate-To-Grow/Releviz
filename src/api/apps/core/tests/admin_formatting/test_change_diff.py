from unittest.mock import MagicMock, patch

from django.test import TestCase

from apps.core.admin_tools.confirmation.fields import compute_change_diff, format_field_value
from apps.core.models import AWSCredentialConfig


class ComputeChangeDiffExtraTest(TestCase):
    def test_skips_changed_field_not_in_form_fields(self):
        obj = AWSCredentialConfig.objects.create(name="X", is_active=True)
        form = MagicMock()
        form.changed_data = ["name", "phantom"]
        form.fields = {"name": MagicMock(label="Name")}
        form.cleaned_data = {"name": "Y", "phantom": "z"}

        diff = compute_change_diff(AWSCredentialConfig, obj.pk, form)
        fields = [d["field"] for d in diff]
        self.assertIn("name", fields)
        self.assertNotIn("phantom", fields)

    def test_get_field_exception_falls_back_to_getattr(self):
        obj = AWSCredentialConfig.objects.create(name="X", is_active=True)
        form = MagicMock()
        form.changed_data = ["is_active"]
        form.fields = {"is_active": MagicMock(label="Active")}
        form.cleaned_data = {"is_active": False}

        real_get_field = AWSCredentialConfig._meta.get_field

        def selective(name, *args, **kwargs):
            # Only blow up for the diff lookup of "is_active"; let the ORM's
            # internal get_field calls (used by objects.get) work normally.
            if name == "is_active":
                raise Exception("no field")
            return real_get_field(name, *args, **kwargs)

        with patch.object(AWSCredentialConfig._meta, "get_field", side_effect=selective):
            diff = compute_change_diff(AWSCredentialConfig, obj.pk, form)
        self.assertEqual(diff[0]["old_value"], "Yes")  # original is_active=True

    def test_foreign_key_old_value(self):
        """A changed FK field resolves the related object via getattr."""
        from apps.core.tests.support.members import make_member
        from apps.scheduling.models import Event, Participant

        member = make_member(email="fk@example.com")
        event = Event.objects.create(code="FK1", name="E", organizer=member)
        participant = Participant.objects.create(
            event=event,
            member=member,
            participant_name="Door",
        )
        form = MagicMock()
        form.changed_data = ["event"]
        form.fields = {"event": MagicMock(label="Event")}
        new_event = Event.objects.create(code="FK2", name="E2", organizer=member)
        form.cleaned_data = {"event": new_event}

        diff = compute_change_diff(Participant, participant.pk, form)
        self.assertEqual(diff[0]["old_value"], str(event))


class FormatFieldValueExtraTest(TestCase):
    def test_real_model_instance(self):
        config = AWSCredentialConfig.objects.create(name="Instance", is_active=True)
        self.assertEqual(format_field_value(config), str(config))

    def test_queryset_joined(self):
        AWSCredentialConfig.objects.create(name="First", is_active=False)
        AWSCredentialConfig.objects.create(name="Second", is_active=False)
        result = format_field_value(AWSCredentialConfig.objects.all())
        self.assertIn(",", result)

    def test_unserializable_list_falls_back_to_str(self):
        class Weird:
            def __repr__(self):
                return "WEIRD"

        # json.dumps with default=str usually succeeds; force a TypeError instead.
        with patch("json.dumps", side_effect=TypeError("nope")):
            result = format_field_value([Weird()])
        self.assertIn("WEIRD", result)
