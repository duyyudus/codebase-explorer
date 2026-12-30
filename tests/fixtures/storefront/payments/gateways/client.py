from .verify import accepted
from .errors import decline
from shared.core.config import STORE


def authorize(cents):
    if not accepted(cents):
        decline(f"{STORE} declined payment")
