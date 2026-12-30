from shared.storage.cache import cache
from shared.core.config import STORE


class StockLock:
    def __init__(self, sku):
        self.key = ("stock", sku)

    def __enter__(self):
        if self.key in cache[STORE]:
            raise RuntimeError("Item busy")
        cache[STORE][self.key] = True

    def __exit__(self, *exc):
        del cache[STORE][self.key]
