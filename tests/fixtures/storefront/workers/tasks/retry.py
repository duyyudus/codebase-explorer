from checkout.services.order import submit
from shared.core.logger import log


def retry(sku, quantity):
    log(f"Retrying order for {sku}")
    return submit(sku, quantity)
