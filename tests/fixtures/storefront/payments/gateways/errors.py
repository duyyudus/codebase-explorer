from shared.core.logger import log


def decline(reason):
    log(reason)
    raise ValueError(reason)
