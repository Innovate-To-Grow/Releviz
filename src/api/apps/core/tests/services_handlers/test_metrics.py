import sys
from types import SimpleNamespace
from unittest.mock import Mock, patch

from django.test import SimpleTestCase, override_settings

from apps.core.services.background_jobs import metrics


class BackgroundJobMetricsTests(SimpleTestCase):
    @override_settings(BACKGROUND_JOB_METRICS_NAMESPACE="")
    def test_publish_metrics_is_disabled_without_namespace(self):
        metrics.publish_worker_metrics({})

    @override_settings(
        BACKGROUND_JOB_METRICS_NAMESPACE="Releviz/Worker",
        AWS_S3_REGION_NAME="us-east-1",
    )
    def test_publish_metrics_emits_all_values(self):
        client = Mock()
        boto3 = SimpleNamespace(client=Mock(return_value=client))
        values = {
            "heartbeat": 1,
            "queue_depth": 2,
            "oldest_job_age_seconds": 3,
            "failed_jobs": 4,
            "uncertain_jobs": 5,
            "uncertain_email_jobs": 6,
        }
        with patch.dict(sys.modules, {"boto3": boto3}):
            metrics.publish_worker_metrics(values)

        boto3.client.assert_called_once_with("cloudwatch", region_name="us-east-1")
        payload = client.put_metric_data.call_args.kwargs
        self.assertEqual(payload["Namespace"], "Releviz/Worker")
        self.assertEqual(len(payload["MetricData"]), 6)

    @override_settings(BACKGROUND_JOB_METRICS_NAMESPACE="Releviz/Worker")
    @patch("apps.core.services.background_jobs.metrics.logger.exception")
    def test_publish_metrics_contains_provider_failures(self, log_exception):
        boto3 = SimpleNamespace(client=Mock(side_effect=RuntimeError("unavailable")))
        with patch.dict(sys.modules, {"boto3": boto3}):
            metrics.publish_worker_metrics({})
        log_exception.assert_called_once()
