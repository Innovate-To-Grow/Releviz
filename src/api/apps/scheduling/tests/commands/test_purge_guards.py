from types import SimpleNamespace
from unittest.mock import patch

from django.core.management.base import CommandError
from django.db.models.query import QuerySet

from apps.authn.models import EmailAuthChallenge, Member
from apps.core.models import AWSCredentialConfig, SiteMaintenanceControl
from apps.mail.models import (
    EmailDeliveryJob,
    EmailDeliveryRequest,
    EmailMessageLog,
    EmailProviderConfig,
)
from apps.scheduling.management.maintenance import audit
from apps.scheduling.tests.commands.purge_fixtures import PurgeSchedulingDataCommandCase


class PurgeGuardsTests(PurgeSchedulingDataCommandCase):
    def test_post_purge_guards_reject_remaining_dependent_records(self):
        SiteMaintenanceControl.objects.create(is_maintenance=True)
        original_exists = QuerySet.exists

        def assert_guard(model, message, *, predicate=None):
            def forced_exists(queryset):
                matches = queryset.model is model and (predicate is None or predicate(queryset))
                return True if matches else original_exists(queryset)

            with (
                patch.object(QuerySet, "exists", new=forced_exists),
                self.assertRaisesMessage(CommandError, message),
            ):
                self.execute()

        cases = [
            (EmailDeliveryRequest, "email delivery requests remain", None),
            (
                EmailDeliveryJob,
                "Targeted email delivery jobs remain",
                lambda queryset: "Status.PROCESSING" not in str(queryset.query.where),
            ),
            (EmailMessageLog, "Scheduling email logs remain", None),
            (EmailAuthChallenge, "Temporary access challenges remain", None),
            (
                Member,
                "Temporary members remain",
                lambda queryset: "is_staff" not in str(queryset.query.where),
            ),
        ]
        for model, message, predicate in cases:
            with self.subTest(model=model._meta.label):
                assert_guard(model, message, predicate=predicate)

    def test_post_purge_guard_rejects_remaining_scheduling_rows(self):
        SiteMaintenanceControl.objects.create(is_maintenance=True)
        fake_query = SimpleNamespace(count=lambda: 1, exists=lambda: True)
        fake_model = SimpleNamespace(
            _meta=SimpleNamespace(label="scheduling.OrphanedRow"),
            objects=SimpleNamespace(using=lambda _database: fake_query),
        )

        with (
            patch.object(
                audit,
                "_scheduling_models",
                return_value=(fake_model,),
            ),
            self.assertRaisesMessage(CommandError, "Scheduling rows remain after purge"),
        ):
            self.execute()

    def test_post_purge_guards_reject_changes_to_preserved_configuration(self):
        SiteMaintenanceControl.objects.create(is_maintenance=True)
        original_values_list = QuerySet.values_list

        def assert_guard(model, message, *, predicate=None):
            matching_calls = 0

            def changed_values(queryset, *fields, **kwargs):
                nonlocal matching_calls
                values = original_values_list(queryset, *fields, **kwargs)
                matches = (
                    queryset.model is model
                    and fields == ("pk",)
                    and (predicate is None or predicate(queryset))
                )
                if not matches:
                    return values
                matching_calls += 1
                materialized = list(values)
                if matching_calls == 2:
                    materialized.append("unexpected-preserved-record")
                return materialized

            with (
                patch.object(QuerySet, "values_list", new=changed_values),
                self.assertRaisesMessage(CommandError, message),
            ):
                self.execute()

        cases = [
            (
                Member,
                "Full member records changed",
                lambda queryset: "NOT" in str(queryset.query.where),
            ),
            (AWSCredentialConfig, "AWS credential configuration changed", None),
            (EmailProviderConfig, "Email provider configuration changed", None),
        ]
        for model, message, predicate in cases:
            with self.subTest(model=model._meta.label):
                assert_guard(model, message, predicate=predicate)
