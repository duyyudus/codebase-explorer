from inventory.storage.items import adjust
from inventory.storage.locks import StockLock
from workers.events.publish import publish


def reserve(sku, quantity):
    if quantity <= 0:
        raise ValueError("Expected positive quantity")
    with StockLock(sku):
        adjust(sku, -quantity)
    publish("reserved", (sku, quantity))
