from django.utils import timezone

from apps.authn.models import AuthRateLimitBucket
from apps.authn.security.limits import RateLimitDecision, _consume_bucket, _limit_config
from apps.authn.security.request_context import _key_hash, client_ip, normalize_security_identity


def _failure_dimensions(email: str, request):
    normalized = normalize_security_identity(email)
    ip_value = client_ip(request)
    return [
        ("identity", normalized),
        ("pair", f"{normalized}|{ip_value}"),
    ]


def password_login_allowed(email: str, request) -> RateLimitDecision:
    now = timezone.now()
    for dimension, raw_key in _failure_dimensions(email, request):
        config = _limit_config("AUTH_FAILURE_LIMITS", "password_login", dimension)
        if config is None:
            continue
        bucket = AuthRateLimitBucket.objects.filter(
            scope=f"password_login_failure:{dimension}",
            key_hash=_key_hash("password_login_failure", dimension, raw_key),
            blocked_until__gt=now,
        ).first()
        if bucket is not None:
            return RateLimitDecision(
                allowed=False,
                retry_after=max(int((bucket.blocked_until - now).total_seconds()), 1),
            )
    return RateLimitDecision(allowed=True)


def record_password_login_failure(email: str, request) -> None:
    for dimension, raw_key in _failure_dimensions(email, request):
        config = _limit_config("AUTH_FAILURE_LIMITS", "password_login", dimension)
        if config is None:
            continue
        _consume_bucket(
            scope="password_login_failure",
            dimension=dimension,
            raw_key=raw_key,
            config=config,
            block_at_limit=True,
        )


def clear_password_login_failures(email: str, request) -> None:
    for dimension, raw_key in _failure_dimensions(email, request):
        AuthRateLimitBucket.objects.filter(
            scope=f"password_login_failure:{dimension}",
            key_hash=_key_hash("password_login_failure", dimension, raw_key),
        ).delete()
