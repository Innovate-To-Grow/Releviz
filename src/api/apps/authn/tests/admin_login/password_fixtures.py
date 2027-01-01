from django.core.cache import cache

from apps.authn.tests.support.admin_login import AdminLoginViewCase

LOGIN_URL = "/admin/login/"


class AdminPasswordLoginCase(AdminLoginViewCase):
    def setUp(self):
        cache.clear()
        super().setUp()

    def tearDown(self):
        cache.clear()
