from shared.storage.db import db
from shared.storage.cache import cache


def health():
    return {"orders": len(db.orders), "cache_keys": len(cache)}
