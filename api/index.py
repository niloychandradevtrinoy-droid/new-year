import mimetypes
import os
import random
from flask import Flask, render_template, request, jsonify

mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("text/css", ".css")

app = Flask(
    __name__,
    template_folder=os.path.join(os.path.dirname(__file__), "..", "templates"),
    static_folder=os.path.join(os.path.dirname(__file__), "..", "static"),
)

WISHES = [
    "May 2027 carry you like a calm river — through quiet forests, past every fear, towards a sky full of light.",
    "Leave every heavy shadow in 2026. May the new year bring you quiet mornings, bold journeys, and unexpected wonder.",
    "Like fireflies finding each other in the dark, may good people and bright moments always find their way to you in 2027.",
    "May every mile you ride in 2027 lead to peace, courage, and dreams that finally come true.",
    "Here is to 365 new sunrises, gentle rivers, and a year that surprises you in the most beautiful ways.",
]


@app.route("/")
def index():
    recipient = request.args.get("to", "Friend").strip()[:40] or "Friend"
    sender = request.args.get("from", "Someone Special").strip()[:40] or "Someone Special"
    return render_template("index.html", recipient=recipient, sender=sender)


@app.route("/api/wish")
@app.route("/api/surprise")
def get_wish():
    return jsonify({
        "year": 2027,
        "message": random.choice(WISHES),
    })


if __name__ == "__main__":
    app.run(debug=True, port=5000)
