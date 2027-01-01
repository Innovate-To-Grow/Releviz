"""Expiration, throttling, and exception types shared by verification steps."""

import secrets
from datetime import timedelta

CHALLENGE_TTL = timedelta(minutes=10)
RESEND_COOLDOWN = timedelta(seconds=60)
MAX_CHALLENGES_PER_HOUR = 10


class AuthChallengeError(RuntimeError):
    """Base exception for auth challenge failures."""


class AuthChallengeInvalid(AuthChallengeError):
    """Raised when a code or token is invalid."""


class AuthChallengeThrottled(AuthChallengeError):
    """Raised when a code is requested too frequently."""

    def __init__(self, message: str, *, retry_after: int = 0):
        super().__init__(message)
        self.retry_after = retry_after


class AuthChallengeDeliveryError(AuthChallengeError):
    """Raised when the SES send fails."""


def _random_code() -> str:
    return f"{secrets.randbelow(1_000_000):06d}"


def _random_token() -> str:
    return secrets.token_urlsafe(32)
