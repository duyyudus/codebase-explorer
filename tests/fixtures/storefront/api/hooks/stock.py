from inventory.services.count import count
from workers.events.publish import publish


def report(sku):
    publish("stock", (sku, count(sku)))
