from checkout.domain.basket import Basket
from checkout.services.pricing import quote
from shared.storage.cache import cache


def preview(sku, quantity):
    basket = Basket(sku, quantity)
    cache["preview"] = basket.total(quote(sku))
    return cache["preview"]
