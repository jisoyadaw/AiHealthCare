import logging
import json
import io
import os
import tempfile
import uuid
from pathlib import Path

from dotenv import load_dotenv
from flask import Flask, jsonify, request, send_from_directory, send_file, url_for
from werkzeug.utils import secure_filename
from werkzeug.exceptions import HTTPException

from brain_of_doctor import brain_of_doctor
from voice_of_patient import transcribe_patient_voice
from voice_of_doctor import convert_text_to_doctor_audio, generate_voice_audio, detect_locale

load_dotenv()
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

BASE_DIR = Path(__file__).resolve().parent
UPLOAD_DIR = BASE_DIR / "uploads"
AUDIO_DIR = BASE_DIR / "generated_audio"
UPLOAD_DIR.mkdir(exist_ok=True)
AUDIO_DIR.mkdir(exist_ok=True)

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 25 * 1024 * 1024  # Max request size: 25 MB

@app.errorhandler(HTTPException)
def http_error(error):
    return jsonify({"error": error.description}), error.code


IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
VIDEO_EXTENSIONS = {".mp4", ".mov", ".avi", ".webm"}
AUDIO_EXTENSIONS = {".wav", ".mp3", ".m4a", ".webm", ".ogg", ".mp4"}

@app.get("/")
def home():
    return send_from_directory(BASE_DIR, "index.html")

@app.get("/<path:filename>")
def frontend_files(filename):

    if filename in {"style.css", "script.js", "favicon.ico"}:
        return send_from_directory(BASE_DIR, filename)
    return jsonify({"error": "Not found"}), 404

@app.post("/api/voice")
def voice_reply():
    data = request.get_json(silent=True) or {}
    text = data.get("text", "")
    if not isinstance(text, str) or not text.strip() or len(text) > 4000:
        return jsonify({"error": "Text must be between 1 and 4000 characters."}), 400
    try:
        audio = generate_voice_audio(text, data.get("voice_style", "auto"),
                                     data.get("voice_language", "auto"),
                                     str(data.get("input_text", ""))[:4000])
        return send_file(io.BytesIO(audio), mimetype="audio/mpeg")
    except Exception:
        logger.exception("Azure voice generation failed")
        return jsonify({"error": "Check Azure Speech configuration or service availability."}), 503


@app.get("/api/health")
def health():
    return jsonify({"status": "ok", "message": "AI Healthcare backend is running"})

def save_upload(file_storage, allowed_extensions):
    if not file_storage or not file_storage.filename:
        return None
    original = secure_filename(file_storage.filename)
    ext = Path(original).suffix.lower()
    if ext not in allowed_extensions:
        raise ValueError(f"Unsupported file type: {ext or 'unknown'}")
    target = UPLOAD_DIR / f"{uuid.uuid4().hex}{ext}"
    file_storage.save(target)
    return target


@app.post("/api/chat")
def chat():
    saved_uploads = []
    try:
        message = (request.form.get("message") or "").strip()
        image_path = save_upload(request.files.get("image"), IMAGE_EXTENSIONS)
        video_path = save_upload(request.files.get("video"), VIDEO_EXTENSIONS)
        audio_path = save_upload(request.files.get("audio"), AUDIO_EXTENSIONS)
        saved_uploads = [p for p in (image_path, video_path, audio_path) if p]

        if audio_path:
            spoken_text = transcribe_patient_voice(str(audio_path))
            patient_text = f"{message}\n{spoken_text}".strip() if message else spoken_text
        else:
            patient_text = message

        if not patient_text and not image_path and not video_path:
            return jsonify({"error": "Type a question or attach an image, video, or audio file."}), 400

        if not patient_text:
            patient_text = "Please carefully describe the uploaded image or video and provide general healthcare information."

        try:
            raw_history = json.loads(request.form.get("history", "[]"))
        except (ValueError, TypeError):
            raw_history = []
        history = []
        if isinstance(raw_history, list):
            for item in raw_history[-12:]:
                if isinstance(item, dict) and item.get("role") in ("user", "assistant") and isinstance(item.get("content"), str):
                    history.append({"role": item["role"], "content": item["content"][:4000]})

        language_hint = detect_locale(patient_text)
        if not any(char.isalpha() for char in patient_text):
            previous_user = next((item["content"] for item in reversed(history) if item["role"] == "user" and any(c.isalpha() for c in item["content"])), "")
            if previous_user:
                language_hint = detect_locale(previous_user)
            elif history:
                language_hint = detect_locale(history[-1]["content"])

        reply = brain_of_doctor(
            patient_text=patient_text,
            history=history,
            language_hint=language_hint,
            image_filepath=str(image_path) if image_path else None,
            video_filepath=str(video_path) if video_path else None,
        )

        result = {
            "patient_text": patient_text,
            "reply": reply,
            "audio_url": None,
            "reply_language": language_hint,
        }

        if request.form.get("voice_reply") == "1":
            try:
                audio_path_out = convert_text_to_doctor_audio(
                        reply, request.form.get("voice_style", "auto"),
                        language_hint, patient_text
                    )
                if audio_path_out and Path(audio_path_out).is_file():
                    audio_name = f"{uuid.uuid4().hex}.mp3"
                    destination = AUDIO_DIR / audio_name
                    destination.write_bytes(Path(audio_path_out).read_bytes())
                    result["audio_url"] = url_for("generated_audio", filename=audio_name)

                    try:
                        Path(audio_path_out).unlink(missing_ok=True)
                    except OSError:
                        logger.warning("Could not remove temporary TTS file")
            except Exception:
                logger.exception("Voice generation failed; returning text answer only")

        return jsonify(result)

    except HTTPException:
        raise
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400
    except Exception:
        logger.exception("Failed to process chat request")
        return jsonify({"error": "The AI service could not respond. Please try again shortly."}), 503
    finally:
        for path in saved_uploads:
            try:
                path.unlink(missing_ok=True)
            except OSError:
                logger.warning("Could not remove temporary upload: %s", path)


@app.get("/api/audio/<path:filename>")
def generated_audio(filename):
    return send_from_directory(AUDIO_DIR, filename, mimetype="audio/mpeg", as_attachment=False)

if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5002, debug=False)
