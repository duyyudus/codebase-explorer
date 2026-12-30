def amount(cents):
    if not isinstance(cents, int) or cents < 0:
        raise ValueError("Expected a non-negative amount in cents")
    return cents
