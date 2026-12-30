from shared.storage.db import db
from shared.core.money import amount
from shared.storage.outbox import enqueue


def record(order_id, cents, action):
    entry = (order_id, amount(cents), action)
    db.payments.append(entry)
    enqueue("payment", entry)


def refundable_order(order_id):
    if any(key == order_id and action == "refund" for key, _, action in db.payments):
        raise ValueError("Already refunded")
    return db.orders[order_id]


def balance(order_id):
    return sum(cents if action == "charge" else -cents
               for key, cents, action in db.payments if key == order_id)
