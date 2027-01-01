from unittest.mock import AsyncMock, patch

from django.test import SimpleTestCase

from apps.scheduling.services.live import listener as listener_module
from apps.scheduling.services.live.listener import (
    listener_connection_kwargs,
    open_listener_connection,
)
from apps.scheduling.tests.live_notifications.postgres import DJANGO_PARAMS, fake_connections


class ListenerConnectionKwargsTests(SimpleTestCase):
    def test_connection_kwargs_strip_the_django_only_keys(self):
        params = dict(DJANGO_PARAMS)
        with patch.object(listener_module, "connections", fake_connections(params)):
            kwargs = listener_connection_kwargs()

        for key in ("cursor_factory", "context", "prepare_threshold"):
            self.assertNotIn(key, kwargs)
        for key in ("dbname", "user", "password", "host", "port", "sslmode", "options"):
            self.assertEqual(kwargs[key], DJANGO_PARAMS[key])
        self.assertEqual(kwargs["client_encoding"], "UTF8")
        # Django's own parameters are copied, never edited in place.
        self.assertEqual(params, DJANGO_PARAMS)

    def test_connection_kwargs_add_keepalives_timeout_and_name(self):
        with patch.object(listener_module, "connections", fake_connections(dict(DJANGO_PARAMS))):
            kwargs = listener_connection_kwargs()

        self.assertEqual(kwargs["application_name"], "releviz-live-listener")
        self.assertEqual(kwargs["connect_timeout"], 10)
        self.assertEqual(kwargs["keepalives"], 1)
        self.assertEqual(kwargs["keepalives_idle"], 30)
        self.assertEqual(kwargs["keepalives_interval"], 10)
        self.assertEqual(kwargs["keepalives_count"], 3)

    async def test_the_default_connector_opens_an_autocommit_psycopg_connection(self):
        connect = AsyncMock(return_value="connection")
        with (
            patch.object(listener_module, "connections", fake_connections(dict(DJANGO_PARAMS))),
            patch("psycopg.AsyncConnection.connect", connect),
        ):
            self.assertEqual(await open_listener_connection(), "connection")

        connect.assert_awaited_once()
        kwargs = connect.await_args.kwargs
        self.assertTrue(kwargs["autocommit"])
        self.assertEqual(kwargs["dbname"], "releviz")
        self.assertEqual(kwargs["sslmode"], "require")
        self.assertEqual(kwargs["application_name"], "releviz-live-listener")
        self.assertNotIn("cursor_factory", kwargs)
