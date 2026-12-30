from shared.core.config import RETURN_DAYS


def eligible(days):
    return 0 <= days <= RETURN_DAYS


def unit_price(sku):
    return {"tea": 350, "coffee": 500}[sku]
