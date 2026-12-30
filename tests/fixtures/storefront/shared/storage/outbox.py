from shared.storage.db import db
from workers.events.topics import topic


def enqueue(event, payload):
    db.events.append((topic(event), payload))
