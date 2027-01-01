from fastapi import FastAPI

class Attachment:
    def main(self):
        return "document"

def cli():
    return FastAPI()

app = cli()

@app.post("/rooms/{room}/messages")
def send_message(room):
    return save_message(room)

def save_message(room):
    return room
