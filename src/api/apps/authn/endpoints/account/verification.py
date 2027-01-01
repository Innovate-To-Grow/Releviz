from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.authn.constants import (
    CONTACT_EMAIL_PRIMARY_FAILED,
    CONTACT_EMAIL_SEND_FAILED,
    VERIFICATION_INVALID,
)
from apps.authn.endpoints.account.contact_emails import _get_contact_email
from apps.authn.endpoints.sessions.responses import challenge_error_response
from apps.authn.security.throttles import EmailCodeUserRequestThrottle, EmailCodeVerifyThrottle
from apps.authn.serializers.contacts.emails import (
    ContactEmailSerializer,
    ContactEmailVerifyCodeSerializer,
)
from apps.authn.services.contacts.contact_emails import (
    resend_contact_email_verification,
    verify_contact_email_code,
)
from apps.authn.services.contacts.ownership import make_contact_email_primary
from apps.authn.services.email.challenges import AuthChallengeInvalid


class ContactEmailRequestVerificationView(APIView):
    permission_classes = [IsAuthenticated]
    # Per-user cap: the anon EmailCodeRequestThrottle never fires for an
    # authenticated caller, leaving SES sends to an attacker-supplied address
    # unbounded.
    throttle_classes = [EmailCodeUserRequestThrottle]

    # noinspection PyMethodMayBeStatic
    def post(self, request, pk):
        contact_email = _get_contact_email(request, pk)
        if contact_email is None:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)

        if contact_email.verified:
            return Response(
                {"detail": "This email is already verified."}, status=status.HTTP_400_BAD_REQUEST
            )

        try:
            result = resend_contact_email_verification(member=request.user, contact_email_id=pk)
        except AuthChallengeInvalid:
            return Response(
                {"detail": CONTACT_EMAIL_SEND_FAILED}, status=status.HTTP_400_BAD_REQUEST
            )
        except Exception as exc:  # noqa: BLE001
            return challenge_error_response(exc)

        return Response(result, status=status.HTTP_202_ACCEPTED)


class ContactEmailVerifyCodeView(APIView):
    permission_classes = [IsAuthenticated]
    throttle_classes = [EmailCodeVerifyThrottle]

    # noinspection PyMethodMayBeStatic
    def post(self, request, pk):
        contact_email = _get_contact_email(request, pk)
        if contact_email is None:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)

        serializer = ContactEmailVerifyCodeSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        try:
            updated = verify_contact_email_code(
                member=request.user,
                contact_email_id=pk,
                code=serializer.validated_data["code"],
            )
        except AuthChallengeInvalid:
            return Response({"detail": VERIFICATION_INVALID}, status=status.HTTP_400_BAD_REQUEST)
        except Exception as exc:  # noqa: BLE001
            return challenge_error_response(exc)

        return Response(ContactEmailSerializer(updated).data, status=status.HTTP_200_OK)


class ContactEmailMakePrimaryView(APIView):
    permission_classes = [IsAuthenticated]

    # noinspection PyMethodMayBeStatic
    def post(self, request, pk):
        contact_email = _get_contact_email(request, pk)
        if contact_email is None:
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)

        try:
            updated = make_contact_email_primary(member=request.user, contact_email_id=pk)
        except AuthChallengeInvalid:
            return Response(
                {"detail": CONTACT_EMAIL_PRIMARY_FAILED}, status=status.HTTP_400_BAD_REQUEST
            )
        except Exception as exc:  # noqa: BLE001
            return challenge_error_response(exc)

        return Response(ContactEmailSerializer(updated).data, status=status.HTTP_200_OK)
