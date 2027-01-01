"""Views for public email-code auth flows."""

from functools import partial

from rest_framework import status
from rest_framework.exceptions import ValidationError as DRFValidationError
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.authn.endpoints.auth.completion import (
    _complete_login,
    _complete_registration,
    _complete_unified_auth,
)
from apps.authn.endpoints.sessions.responses import auth_success_response
from apps.authn.security import enforce_cookie_request_origin
from apps.authn.security.throttles import EmailCodeRequestThrottle, EmailCodeVerifyThrottle
from apps.authn.serializers.email_code import (
    LoginCodeRequestSerializer,
    LoginCodeVerifySerializer,
    PasswordResetConfirmSerializer,
    PasswordResetRequestSerializer,
    PasswordResetVerifySerializer,
    RegisterResendCodeSerializer,
    RegisterVerifyCodeSerializer,
    UnifiedEmailAuthRequestSerializer,
    UnifiedEmailAuthVerifySerializer,
)
from apps.authn.services.members.register import validated_registration_details

from .email_code_helpers import auth_challenge_response, request_code_response


class LoginCodeRequestView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [EmailCodeRequestThrottle]

    # noinspection PyMethodMayBeStatic
    def post(self, request):
        return request_code_response(request, LoginCodeRequestSerializer)


class EmailAuthRequestCodeView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [EmailCodeRequestThrottle]

    # noinspection PyMethodMayBeStatic
    def post(self, request):
        return request_code_response(request, UnifiedEmailAuthRequestSerializer)


class LoginCodeVerifyView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [EmailCodeVerifyThrottle]

    # noinspection PyMethodMayBeStatic
    def post(self, request):
        enforce_cookie_request_origin(request)
        serializer = LoginCodeVerifySerializer(
            data=request.data,
            context={"approved_callback": _complete_login},
        )
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        return auth_success_response(
            serializer.validated_data["approved_result"],
            request=request,
            response_status=status.HTTP_200_OK,
        )


class EmailAuthVerifyCodeView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [EmailCodeVerifyThrottle]

    # noinspection PyMethodMayBeStatic
    def post(self, request):
        enforce_cookie_request_origin(request)
        serializer = UnifiedEmailAuthVerifySerializer(
            data=request.data,
            context={"approved_callback": _complete_unified_auth},
        )
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        return auth_success_response(
            serializer.validated_data["approved_result"],
            request=request,
            response_status=status.HTTP_200_OK,
        )


class RegisterVerifyCodeView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [EmailCodeVerifyThrottle]

    # noinspection PyMethodMayBeStatic
    def post(self, request):
        enforce_cookie_request_origin(request)
        # A temporary member's upgrade carries its password and names here, next
        # to the emailed code, so only the mailbox holder can set them.
        try:
            details = (
                validated_registration_details(request.data) if "password" in request.data else None
            )
        except DRFValidationError as exc:
            return Response(exc.detail, status=status.HTTP_400_BAD_REQUEST)
        serializer = RegisterVerifyCodeSerializer(
            data=request.data,
            context={"approved_callback": partial(_complete_registration, details=details)},
        )
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        return auth_success_response(
            serializer.validated_data["approved_result"],
            request=request,
            response_status=status.HTTP_200_OK,
        )


class RegisterResendCodeView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [EmailCodeRequestThrottle]

    # noinspection PyMethodMayBeStatic
    def post(self, request):
        return request_code_response(request, RegisterResendCodeSerializer)


class PasswordResetRequestView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [EmailCodeRequestThrottle]

    # noinspection PyMethodMayBeStatic
    def post(self, request):
        return request_code_response(request, PasswordResetRequestSerializer)


class PasswordResetVerifyView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [EmailCodeVerifyThrottle]

    # noinspection PyMethodMayBeStatic
    def post(self, request):
        return auth_challenge_response(request, PasswordResetVerifySerializer)


class PasswordResetConfirmView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [EmailCodeVerifyThrottle]

    # noinspection PyMethodMayBeStatic
    def post(self, request):
        return auth_challenge_response(request, PasswordResetConfirmSerializer)
