from checkout.domain.basket import Basket
from .pricing import quote
from payments.services.charge import charge
from inventory.services.reserve import reserve
from workers.events.publish import publish
from shared.storage.db import db


def submit(sku, quantity):
    basket = Basket(sku, quantity)
    total = basket.total(quote(sku))
    order_id = len(db.orders) + 1
    charge(order_id, total)
    reserve(sku, quantity)
    db.orders[order_id] = (sku, quantity, total)
    publish("receipt", order_id)
    return order_id
