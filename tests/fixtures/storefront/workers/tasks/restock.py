from inventory.services.count import count
from inventory.services.reserve import reserve


def needs_restock(sku):
    return count(sku) < 3


def fill_backorder(sku, quantity):
    if count(sku) >= quantity:
        reserve(sku, quantity)
        return True
    return False
