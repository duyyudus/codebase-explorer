from .topics import topic
from shared.storage.outbox import enqueue


def publish(event, payload):
    enqueue(event, payload)
    return topic(event)
