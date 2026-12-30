from shared.core.config import STORE


def topic(event):
    return f"{STORE}.{event}"
