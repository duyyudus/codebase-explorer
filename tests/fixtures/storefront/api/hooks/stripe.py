from payments.gateways.verify import accepted
from payments.services.ledger import balance
from workers.events.publish import publish


def confirm(order_id, cents):
    if accepted(cents) and balance(order_id) == cents:
        publish("confirmed", order_id)
        return True
    return False
