from shared.core.config import PAYMENT_LIMIT


def accepted(cents):
    return 0 < cents <= PAYMENT_LIMIT
