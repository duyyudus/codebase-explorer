from payments.services.refund import refund
from inventory.services.release import release
from workers.events.publish import publish
from checkout.domain.policy import eligible


def return_order(order_id, days):
    if not eligible(days):
        raise ValueError("Return window closed")
    sku, quantity = refund(order_id)
    release(sku, quantity)
    publish("returned", order_id)
