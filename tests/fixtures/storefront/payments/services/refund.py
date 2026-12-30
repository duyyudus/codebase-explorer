from payments.gateways.client import authorize
from .ledger import record, refundable_order
from shared.core.money import amount


def refund(order_id):
    sku, quantity, cents = refundable_order(order_id)
    authorize(amount(cents))
    record(order_id, cents, "refund")
    return sku, quantity
