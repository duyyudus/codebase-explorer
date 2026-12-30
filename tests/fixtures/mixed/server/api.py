from .stats import average

def summarize(values):
    return {"value": average(values)}
