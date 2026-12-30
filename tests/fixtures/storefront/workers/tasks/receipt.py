from payments.services.ledger import balance
from shared.core.logger import log


def receipt(order_id):
    cents = balance(order_id)
    log(f"Order {order_id} paid {cents} cents")
    return cents
