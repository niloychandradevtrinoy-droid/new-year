import asyncio
import io
import mimetypes
import os
import random
from flask import Flask, render_template, request, jsonify, Response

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


async def _synthesize_edge_tts(text: str, voice: str = "bn-BD-PradeepNeural", rate: str = "+4%") -> bytes:
    import edge_tts
    comm = edge_tts.Communicate(text=text, voice=voice, rate=rate)
    buf = io.BytesIO()
    async for chunk in comm.stream():
        if chunk["type"] == "audio":
            buf.write(chunk["data"])
    return buf.getvalue()


@app.route("/api/tts")
def tts():
    """Realistic Bangladeshi Bengali neural voice (PradeepNeural) via edge-tts."""
    text = (request.args.get("text") or "").strip()[:240]
    if not text:
        return jsonify({"error": "missing text"}), 400
    voice = request.args.get("voice", "bn-BD-PradeepNeural")
    rate = request.args.get("rate", "+4%")
    try:
        audio_bytes = asyncio.run(_synthesize_edge_tts(text, voice=voice, rate=rate))
        if not audio_bytes:
            return jsonify({"error": "empty audio"}), 502
        return Response(
            audio_bytes,
            mimetype="audio/mpeg",
            headers={"Cache-Control": "public, max-age=86400"},
        )
    except Exception as exc:
        return jsonify({"error": str(exc)}), 503


if __name__ == "__main__":
    app.run(debug=True, port=5000)
