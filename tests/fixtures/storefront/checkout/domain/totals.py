from shared.core.money import amount


def subtotal(price, quantity):
    return amount(price) * quantity
