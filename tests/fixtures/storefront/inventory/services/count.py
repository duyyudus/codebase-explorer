from inventory.storage.queries import quantity
from shared.storage.cache import cache


def count(sku):
    cache[("count", sku)] = quantity(sku)
    return cache[("count", sku)]
