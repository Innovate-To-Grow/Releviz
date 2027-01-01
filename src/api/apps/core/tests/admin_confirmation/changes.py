"""Integration tests for typed confirmation on current admin forms."""

CHANGE_SESSION_KEY = "_admin_pending_change_core_awscredentialconfig"


ADD_URL = "admin:core_awscredentialconfig_add"


CONFIRM_URL = "admin:core_awscredentialconfig_confirm_change"


def _form_data(name: str, *, active=False):
    return {
        "name": name,
        "is_active": "on" if active else "",
        "access_key_id": "",
        "default_region": "us-west-2",
        "secret_access_key": "",
    }


def _confirm_change_data(client, confirmation_word, *, token=None):
    return {
        "confirmation_word": confirmation_word,
        "token": token or client.session[CHANGE_SESSION_KEY]["token"],
    }
