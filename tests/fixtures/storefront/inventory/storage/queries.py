from shared.storage.db import db
from . import items


def quantity(sku):
    return db.stock.get(sku, 0)


def low_stock(threshold):
    return [sku for sku in db.stock if items.available(sku) < threshold]
