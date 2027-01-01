"""Email verification challenges: issue, verify, consume."""

from __future__ import annotations

from apps.authn.services.verification.consumption import (
    consume_login_or_registration_challenge,
    consume_verification_token,
    mark_challenge_verified,
)
from apps.authn.services.verification.issue import issue_email_challenge
from apps.authn.services.verification.policy import (
    CHALLENGE_TTL,
    MAX_CHALLENGES_PER_HOUR,
    RESEND_COOLDOWN,
    AuthChallengeDeliveryError,
    AuthChallengeError,
    AuthChallengeInvalid,
    AuthChallengeThrottled,
)
from apps.authn.services.verification.verify import (
    verify_email_code,
    verify_email_code_and_mint_token,
    verify_email_code_for_purposes,
)


def verify_email_challenge(
    *,
    email: str,
    code: str,
    purpose: str,
    consume: bool = True,
    scope_key: str = "",
):
    """Verify an email challenge code — backward-compatible with the old flat-services API.

    ``scope_key`` is accepted for compatibility but not used; the model
    no longer carries a scope-key column.
    """
    return verify_email_code(
        purpose=purpose,
        target_email=email,
        code=code,
    )


__all__ = [
    "AuthChallengeDeliveryError",
    "AuthChallengeError",
    "AuthChallengeInvalid",
    "AuthChallengeThrottled",
    "CHALLENGE_TTL",
    "consume_login_or_registration_challenge",
    "consume_verification_token",
    "issue_email_challenge",
    "mark_challenge_verified",
    "MAX_CHALLENGES_PER_HOUR",
    "RESEND_COOLDOWN",
    "verify_email_challenge",
    "verify_email_code",
    "verify_email_code_and_mint_token",
    "verify_email_code_for_purposes",
]
