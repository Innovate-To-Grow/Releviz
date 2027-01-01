from dataclasses import dataclass
from datetime import timedelta

from django.conf import settings
from django.db import transaction
from django.utils import timezone
from rest_framework.throttling import BaseThrottle

from apps.authn.models import AuthRateLimitBucket
from apps.authn.security.request_context import (
    _key_hash,
    client_ip,
    logger,
    normalize_security_identity,
)


@dataclass(frozen=True)
class RateLimitDecision:
    allowed: bool
    retry_after: int = 0


def _seconds(value, default: int) -> int:
    try:
        return max(int(value), 1)
    except (TypeError, ValueError):
        return default


def _limit_config(setting_name: str, scope: str, dimension: str):
    scopes = getattr(settings, setting_name, {})
    config = scopes.get(scope, {}).get(dimension)
    if not config:
        return None
    window = _seconds(config.get("window"), 60)
    return {
        "limit": _seconds(config.get("limit"), 1),
        "window": window,
        "block": _seconds(config.get("block"), window),
    }


@transaction.atomic
def _consume_bucket(
    *,
    scope: str,
    dimension: str,
    raw_key: str,
    config: dict,
    block_at_limit: bool,
    cost: int = 1,
) -> RateLimitDecision:
    """Atomically consume capacity from a shared, database-backed bucket."""
    now = timezone.now()
    key_hash = _key_hash(scope, dimension, raw_key)
    bucket, _created = AuthRateLimitBucket.objects.select_for_update().get_or_create(
        scope=f"{scope}:{dimension}",
        key_hash=key_hash,
        defaults={"window_started_at": now},
    )

    if bucket.blocked_until and bucket.blocked_until > now:
        decision = RateLimitDecision(
            allowed=False,
            retry_after=max(int((bucket.blocked_until - now).total_seconds()), 1),
        )
        logger.warning(
            "auth_rate_limit_blocked",
            extra={
                "auth_scope": scope,
                "auth_dimension": dimension,
                "auth_key": key_hash[:16],
                "retry_after": decision.retry_after,
            },
        )
        return decision

    window_ends = bucket.window_started_at + timedelta(seconds=config["window"])
    if window_ends <= now:
        bucket.request_count = 0
        bucket.window_started_at = now
        bucket.blocked_until = None

    bucket.request_count += max(int(cost), 1)
    threshold_reached = (
        bucket.request_count >= config["limit"]
        if block_at_limit
        else bucket.request_count > config["limit"]
    )
    if threshold_reached:
        bucket.blocked_until = now + timedelta(seconds=config["block"])
    bucket.save(
        update_fields=[
            "request_count",
            "window_started_at",
            "blocked_until",
            "updated_at",
        ]
    )
    if threshold_reached:
        logger.warning(
            "auth_rate_limit_threshold_reached",
            extra={
                "auth_scope": scope,
                "auth_dimension": dimension,
                "auth_key": key_hash[:16],
                "retry_after": config["block"],
            },
        )
        return RateLimitDecision(allowed=False, retry_after=config["block"])
    return RateLimitDecision(allowed=True)


def consume_request_rate_limit(
    scope: str,
    request,
    identity: str = "",
    *,
    cost: int = 1,
) -> RateLimitDecision:
    """Apply the configured IP and identity limits for one request."""
    dimensions = [("ip", client_ip(request))]
    normalized_identity = normalize_security_identity(identity)
    if normalized_identity:
        dimensions.append(("identity", normalized_identity))

    for dimension, raw_key in dimensions:
        config = _limit_config("AUTH_RATE_LIMITS", scope, dimension)
        if config is None:
            continue
        decision = _consume_bucket(
            scope=scope,
            dimension=dimension,
            raw_key=raw_key,
            config=config,
            block_at_limit=False,
            cost=cost,
        )
        if not decision.allowed:
            return decision
    return RateLimitDecision(allowed=True)


class AuthRateThrottle(BaseThrottle):
    def __init__(self):
        self.retry_after = 0

    def allow_request(self, request, view):
        scope = getattr(view, "auth_rate_scope", "")
        if not scope:
            return True
        methods = getattr(view, "auth_rate_methods", None)
        if methods is not None and request.method not in methods:
            return True
        identity_getter = getattr(view, "get_auth_rate_identity", None)
        if callable(identity_getter):
            identity = identity_getter(request)
        else:
            identity = request.data.get("email", "") if hasattr(request, "data") else ""
        decision = consume_request_rate_limit(scope, request, identity)
        self.retry_after = decision.retry_after
        return decision.allowed

    def wait(self):
        return self.retry_after or None
