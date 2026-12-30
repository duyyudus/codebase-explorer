from checkout.services.order import submit
from checkout.services.pricing import quote
from shared.core.logger import log


def place_order(sku, quantity):
    log(f"Order total {quote(sku, quantity)} cents")
    return submit(sku, quantity)
