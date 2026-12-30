from checkout.services.returns import return_order
from shared.core.logger import log


def cancel(order_id, days=0):
    return_order(order_id, days)
    log(f"Refunded order {order_id}")
