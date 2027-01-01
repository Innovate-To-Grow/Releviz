"""Tests for ContentSecurityPolicyMiddleware."""

from django.core.cache import cache
from django.test import RequestFactory, TestCase

from apps.core.middleware import ContentSecurityPolicyMiddleware


class CSPHeaderCase(TestCase):
    def setUp(self):
        self.factory = RequestFactory()
        cache.clear()

        def _view(_request):
            from django.http import HttpResponse

            return HttpResponse("ok")

        self.middleware = ContentSecurityPolicyMiddleware(_view)

    def _header(self):
        request = self.factory.get("/")
        response = self.middleware(request)
        return response, response.get("Content-Security-Policy-Report-Only", "")
