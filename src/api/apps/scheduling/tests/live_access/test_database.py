from unittest.mock import patch

from django.test import SimpleTestCase

from apps.scheduling.endpoints.events import stream as stream_view
from apps.scheduling.endpoints.events.stream import release_request_db_connection


class ReleaseRequestDbConnectionTests(SimpleTestCase):
    def test_releases_the_connection_outside_an_atomic_block(self):
        with patch.object(stream_view, "connection") as connection:
            connection.in_atomic_block = False
            release_request_db_connection()
        connection.close.assert_called_once_with()

    def test_leaves_the_connection_alone_inside_an_atomic_block(self):
        with patch.object(stream_view, "connection") as connection:
            connection.in_atomic_block = True
            release_request_db_connection()
        connection.close.assert_not_called()
