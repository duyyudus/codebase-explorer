from . import queries
from shared.storage.db import db


def available(sku):
    return queries.quantity(sku)


def adjust(sku, delta):
    remaining = available(sku) + delta
    if remaining < 0:
        raise ValueError("Insufficient inventory")
    db.stock[sku] = remaining
