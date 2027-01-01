from types import SimpleNamespace


class APIError(Exception):
    """Minimal provider error exposing the public response status shape."""

    def __init__(self, status_code: int):
        self.response = SimpleNamespace(status_code=status_code)
        super().__init__("Google Sheets request failed")


def _provider_api_error(status_code: int) -> APIError:
    return APIError(status_code)
