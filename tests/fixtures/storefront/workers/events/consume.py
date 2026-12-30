from .topics import topic
from workers.tasks.receipt import receipt
from workers.tasks.restock import needs_restock
from workers.tasks.retry import retry


def consume(event, payload):
    if event == topic("receipt"):
        return receipt(payload)
    if event == topic("reserved"):
        return needs_restock(payload[0])
    if event == topic("retry"):
        return retry(*payload)
