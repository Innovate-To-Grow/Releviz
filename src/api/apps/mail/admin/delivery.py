from django.contrib import admin, messages
from unfold.admin import ModelAdmin

from apps.core.admin import AppAccessPermissionMixin
from apps.mail.models import EmailDeliveryJob, EmailDeliveryRequest, EmailMessageLog
from apps.mail.services import retry_uncertain_email_job


@admin.register(EmailMessageLog)
class EmailMessageLogAdmin(AppAccessPermissionMixin, ModelAdmin):
    list_display = ("message_type", "recipient", "status", "subject", "created_at")
    list_filter = ("message_type", "status")
    search_fields = ("recipient", "subject", "provider_message_id", "error")
    readonly_fields = (
        "message_type",
        "recipient",
        "subject",
        "status",
        "provider_message_id",
        "error",
        "event",
        "invitation",
        "delivery_job",
        "created_at",
        "updated_at",
    )


@admin.register(EmailDeliveryJob)
class EmailDeliveryJobAdmin(AppAccessPermissionMixin, ModelAdmin):
    actions = ("retry_uncertain_deliveries",)
    list_display = (
        "message_type",
        "recipient",
        "status",
        "attempt_count",
        "max_attempts",
        "next_attempt_at",
        "event",
        "member",
    )
    list_filter = ("message_type", "status")
    search_fields = (
        "recipient",
        "subject",
        "idempotency_key",
        "message_id",
        "provider_message_id",
        "event__code",
        "member__contact_emails__email_address",
        "invitation__email",
    )
    readonly_fields = (
        "idempotency_key",
        "message_type",
        "recipient",
        "subject",
        "body",
        "html_body",
        "content_encrypted",
        "attachments",
        "message_id",
        "event",
        "invitation",
        "member",
        "auth_challenge",
        "status",
        "attempt_count",
        "max_attempts",
        "next_attempt_at",
        "locked_at",
        "lock_token",
        "provider_call_started_at",
        "sent_at",
        "provider_message_id",
        "last_error",
        "created_at",
        "updated_at",
    )

    @admin.action(description="Manually retry selected uncertain deliveries")
    def retry_uncertain_deliveries(self, request, queryset):
        retried = 0
        for job in queryset.filter(status=EmailDeliveryJob.Status.UNCERTAIN):
            if retry_uncertain_email_job(job.pk):
                self.log_change(
                    request,
                    job,
                    "Manually requeued an uncertain email delivery.",
                )
                retried += 1
        self.message_user(
            request,
            f"{retried} uncertain email delivery job(s) requeued.",
            level=messages.WARNING if retried else messages.INFO,
        )


@admin.register(EmailDeliveryRequest)
class EmailDeliveryRequestAdmin(AppAccessPermissionMixin, ModelAdmin):
    list_display = (
        "operation",
        "event",
        "requested_by",
        "recipient_count",
        "created_job_count",
        "idempotency_key",
        "created_at",
    )
    list_filter = ("operation",)
    search_fields = (
        "event__code",
        "event__name",
        "requested_by__contact_emails__email_address",
        "idempotency_key",
        "request_fingerprint",
    )
    readonly_fields = (
        "event",
        "requested_by",
        "operation",
        "idempotency_key",
        "request_fingerprint",
        "recipient_count",
        "created_job_count",
        "jobs",
        "created_at",
        "updated_at",
    )
