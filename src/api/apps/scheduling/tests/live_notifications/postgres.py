import asyncio
from types import SimpleNamespace

from apps.scheduling.services.live.listener import CHANNEL

# A script item that keeps the notification stream open until it is cancelled,
# which is how a healthy connection behaves.
HOLD = object()


DJANGO_PARAMS = {
    "dbname": "releviz",
    "user": "app",
    "password": "secret",
    "host": "db.internal",
    "port": "5432",
    "sslmode": "require",
    "options": "-c statement_timeout=5000",
    "client_encoding": "UTF8",
    "cursor_factory": object,
    "context": object(),
    "prepare_threshold": None,
}


def fake_connections(params):
    return {"default": SimpleNamespace(get_connection_params=lambda: params)}


class FakeBroker:
    def __init__(self):
        self.published = []
        # Every call in the order it arrived, with ``"all"`` for a resync.
        self.calls = []

    def publish(self, event_pk):
        self.published.append(event_pk)
        self.calls.append(event_pk)

    def publish_all(self):
        self.calls.append("all")


class FakeAsyncConnection:
    """A scripted stand-in for psycopg's async connection.

    ``script`` lists the notification payloads to deliver in order. An
    exception instance is raised from the stream at that point, ``HOLD``
    keeps the stream open, and the stream ends when the list runs out.
    ``listen_error`` is raised from ``execute`` instead, as a ``LISTEN`` the
    server refused would be.
    """

    def __init__(self, script=(), *, listen_error=None):
        self.script = list(script)
        self.listen_error = listen_error
        self.executed = []
        self.closed = False
        self.held = asyncio.Event()

    async def execute(self, sql):
        self.executed.append(sql)
        if self.listen_error is not None:
            raise self.listen_error

    async def close(self):
        self.closed = True

    async def notifies(self):
        for item in self.script:
            if item is HOLD:
                self.held.set()
                await asyncio.Event().wait()
            if isinstance(item, Exception):
                raise item
            yield SimpleNamespace(channel=CHANNEL, payload=item, pid=1)


class FakeConnector:
    """Hands out scripted connections, raising the exceptions listed between them.

    Once the script runs out the next attempt flags ``idle`` and waits until it
    is cancelled, so a test can inspect the listener at a known point.
    """

    def __init__(self, script):
        self.script = list(script)
        self.attempts = 0
        self.idle = asyncio.Event()

    async def __call__(self):
        self.attempts += 1
        if not self.script:
            self.idle.set()
            await asyncio.Event().wait()
        item = self.script.pop(0)
        if isinstance(item, Exception):
            raise item
        return item


class RecordedSleep:
    def __init__(self):
        self.calls = []

    async def __call__(self, seconds):
        self.calls.append(seconds)
