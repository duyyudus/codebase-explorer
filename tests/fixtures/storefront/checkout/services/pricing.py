from checkout.domain.totals import subtotal
from checkout.domain.policy import unit_price
from shared.core.money import amount


def quote(sku, quantity=1):
    return amount(subtotal(unit_price(sku), quantity))
