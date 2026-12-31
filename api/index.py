import os
from flask import Flask, render_template, request, jsonify

app = Flask(
    __name__,
    template_folder=os.path.join(os.path.dirname(__file__), "..", "templates"),
    static_folder=os.path.join(os.path.dirname(__file__), "..", "static"),
)

SURPRISE_WISHES = [
    {
        "title": "Golden Fortune 2027",
        "message": "May 2027 bring you unexpected breakthroughs, endless laughter, and dreams that turn into reality!",
        "emoji": "✨"
    },
    {
        "title": "Starlight Blessing",
        "message": "Every star in tonight's sky is a wish for your happiness, health, and unstoppable success!",
        "emoji": "🌟"
    },
    {
        "title": "Magic Gift Box",
        "message": "You unlocked a secret New Year blessing: 365 days of joy, 52 weeks of peace, and 12 months of wonder!",
        "emoji": "🎁"
    },
    {
        "title": "Midnight Spark",
        "message": "Leave the worries in 2026! Step into 2027 with courage, love, and a heart full of excitement!",
        "emoji": "🎆"
    },
    {
        "title": "Dollhouse Cheer",
        "message": "All the New Year dolls are dancing for you! Wishing you a magical, unforgettable year ahead!",
        "emoji": "🧸"
    },
    {
        "title": "Cosmic Surprise",
        "message": "The universe has big plans for you in 2027. Keep shining bright and never stop dreaming!",
        "emoji": "🚀"
    }
]


@app.route("/")
def index():
    recipient = request.args.get("to", "Friend")
    sender = request.args.get("from", "Someone Special")
    return render_template("index.html", recipient=recipient, sender=sender)


@app.route("/api/surprise")
def get_surprise():
    import random
    wish = random.choice(SURPRISE_WISHES)
    return jsonify(wish)


if __name__ == "__main__":
    app.run(debug=True, port=5000)
