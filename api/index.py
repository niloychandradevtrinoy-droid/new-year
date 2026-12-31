import asyncio
import io
import mimetypes
import os
import random
import re
import urllib.parse
import urllib.request
from flask import Flask, render_template, request, jsonify, Response

mimetypes.add_type("application/javascript", ".js")
mimetypes.add_type("text/css", ".css")
mimetypes.add_type("audio/mpeg", ".mp3")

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


async def _synthesize_edge_tts(
    text: str,
    voice: str = "bn-BD-PradeepNeural",
    rate: str = "-2%",
    pitch: str = "-2Hz",
) -> bytes:
    import edge_tts

    comm = edge_tts.Communicate(text=text, voice=voice, rate=rate, pitch=pitch)
    buf = io.BytesIO()
    async for chunk in comm.stream():
        if chunk["type"] == "audio":
            buf.write(chunk["data"])
    return buf.getvalue()


def _split_tts_chunks(text: str, max_len: int = 180) -> list[str]:
    text = re.sub(r"\s+", " ", text).strip()
    if len(text) <= max_len:
        return [text]

    parts = re.split(r"(?<=[।!?,;])\s*", text)
    chunks: list[str] = []
    current = ""
    for part in parts:
        part = part.strip()
        if not part:
            continue
        if len(part) > max_len:
            words = part.split(" ")
            for word in words:
                candidate = f"{current} {word}".strip() if current else word
                if len(candidate) <= max_len:
                    current = candidate
                else:
                    if current:
                        chunks.append(current)
                    current = word[:max_len]
        else:
            candidate = f"{current} {part}".strip() if current else part
            if len(candidate) <= max_len:
                current = candidate
            else:
                if current:
                    chunks.append(current)
                current = part
    if current:
        chunks.append(current)
    return chunks


def _synthesize_gtts_fallback(text: str) -> bytes:
    chunks = _split_tts_chunks(text, max_len=180)
    out = io.BytesIO()
    headers = {
        "User-Agent": (
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
            "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
        ),
        "Accept": "audio/mpeg,*/*;q=0.9",
        "Referer": "https://translate.google.com/",
    }
    for chunk in chunks:
        q = urllib.parse.quote(chunk, safe="")
        url = f"https://translate.google.com/translate_tts?ie=UTF-8&tl=bn&client=tw-ob&q={q}"
        req = urllib.request.Request(url, headers=headers)
        with urllib.request.urlopen(req, timeout=8) as resp:
            data = resp.read()
            if not data:
                raise RuntimeError("Empty chunk from Google Translate TTS")
            out.write(data)
    return out.getvalue()


@app.route("/api/tts")
def tts():
    """Realistic Bangladeshi Bengali neural voice with automatic fallback."""
    text = (request.args.get("text") or "").strip()[:300]
    if not text:
        return jsonify({"error": "missing text"}), 400
    voice = request.args.get("voice", "bn-BD-PradeepNeural")
    rate = request.args.get("rate", "-2%")
    pitch = request.args.get("pitch", "-2Hz")

    errors = []
    try:
        audio_bytes = asyncio.run(
            _synthesize_edge_tts(text, voice=voice, rate=rate, pitch=pitch)
        )
        if audio_bytes:
            return Response(
                audio_bytes,
                mimetype="audio/mpeg",
                headers={"Cache-Control": "public, max-age=86400"},
            )
        errors.append("edge-tts returned empty audio")
    except Exception as exc:
        errors.append(f"edge-tts: {exc}")

    try:
        audio_bytes = _synthesize_gtts_fallback(text)
        if audio_bytes:
            return Response(
                audio_bytes,
                mimetype="audio/mpeg",
                headers={"Cache-Control": "public, max-age=86400"},
            )
        errors.append("gtts fallback returned empty audio")
    except Exception as exc:
        errors.append(f"gtts fallback: {exc}")

    return jsonify({"error": " | ".join(errors)}), 503


if __name__ == "__main__":
    app.run(debug=True, port=5000)
