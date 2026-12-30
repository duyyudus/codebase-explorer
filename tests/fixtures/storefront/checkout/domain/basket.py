from .totals import subtotal
from inventory.storage.items import available


class Basket:
    def __init__(self, sku, quantity):
        if not isinstance(quantity, int) or not 0 < quantity <= available(sku):
            raise ValueError("Invalid quantity")
        self.sku = sku
        self.quantity = quantity

    def total(self, price):
        return subtotal(price, self.quantity)
