from shared.core.config import STORE
from shared.core.logger import log


class Database:
    def __init__(self):
        self.orders = {}
        self.payments = []
        self.events = []
        self.stock = {"tea": 10, "coffee": 5}
        log(f"Opened {STORE} in memory")


db = Database()
