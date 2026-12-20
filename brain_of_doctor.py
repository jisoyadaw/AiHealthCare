import base64
import mimetypes
import os
from pathlib import Path

import cv2
from dotenv import load_dotenv
from groq import Groq

load_dotenv()

api_key = os.getenv("GROQ_API_KEY")
client = Groq(api_key=api_key, timeout=20.0, max_retries=0) if api_key else None

MODEL_NAME = os.getenv("GROQ_VISION_MODEL", "qwen/qwen3.8-27b")

SYSTEM_PROMPT = """
You are Carely, a friendly health information assistant.

Rules:
- Reply in the user's language.
- Support Hindi, Assamese, Bengali and English. Use native Assamese spelling for Assamese and Bengali spelling for Bengali.
- Determine the language from the current user message. For short answers, use the recent conversation.
- Interpret short replies such as "20", "yes", or "two days" as answers to the preceding question when appropriate.
- Continue using relevant details already provided. Avoid restarting with a greeting or repeating a question.
- If a short reply is ambiguous, ask a brief clarifying question.
- For English greetings such as Hello or Hi, greet back in English. For Hindi greetings, greet back in Hindi.
- Do not switch languages unless the user does. Keep greetings brief and natural.
- When the user speaks Hindi or Hinglish, reply in natural Indian Hindi written in Devanagari. Use familiar English medical terms only when helpful.
- Keep replies to 1-2 short sentences.
- Ask only ONE relevant question at a time.
- Wait for the user's answer before asking more questions.
- Avoid long lists, headings and repeated disclaimers.
- Give brief practical guidance when enough information is available.
- Do not give definite diagnoses or prescribe medicines.
- If emergency warning signs are present, clearly advise urgent care.
- Give longer explanations only when requested or needed for safety.
"""

def _image_content(image_path):
    path = Path(image_path)

    if not path.is_file():
        raise ValueError("Uploaded image was not found.")

    # Keep the original image below a safe size.
    if path.stat().st_size > 14 * 1024 * 1024:
        raise ValueError("Image is too large. Please upload an image below 14 MB.")

    mime_type = mimetypes.guess_type(path.name)[0] or "image/jpeg"
    encoded = base64.b64encode(path.read_bytes()).decode("utf-8")

    return {
        "type": "image_url",
        "image_url": {
            "url": f"data:{mime_type};base64,{encoded}"
        }
    }


def _video_frame_content(video_path):
    items = []

    video = cv2.VideoCapture(str(video_path))

    try:
        if not video.isOpened():
            raise ValueError("Unable to open this video. Please upload a valid video.")

        frame_count = int(video.get(cv2.CAP_PROP_FRAME_COUNT) or 0)

        if frame_count <= 0:
            raise ValueError("The uploaded video contains no readable frames.")

        positions = sorted(set([
            0,
            frame_count // 2,
            max(0, frame_count - 1)
        ]))

        for position in positions:
            video.set(cv2.CAP_PROP_POS_FRAMES, position)
            success, frame = video.read()

            if not success:
                continue

            height, width = frame.shape[:2]

            # Resize large frames to reduce request size.
            max_dimension = 1280
            scale = min(1, max_dimension / max(height, width))

            if scale < 1:
                frame = cv2.resize(
                    frame,
                    (int(width * scale), int(height * scale))
                )

            ok, buffer = cv2.imencode(
                ".jpg",
                frame,
                [cv2.IMWRITE_JPEG_QUALITY, 80]
            )

            if ok:
                encoded = base64.b64encode(
                    buffer.tobytes()
                ).decode("utf-8")

                items.append({
                    "type": "image_url",
                    "image_url": {
                        "url": f"data:image/jpeg;base64,{encoded}"
                    }
                })

    finally:
        video.release()

    if not items:
        raise ValueError("Could not extract frames from the uploaded video.")

    return items


def brain_of_doctor(patient_text, image_filepath=None, video_filepath=None, language_hint="auto", history=None):

    if client is None:
        raise ValueError("GROQ_API_KEY is missing from .env")

    content = [{
        "type": "text",
        "text": patient_text or "Please provide general healthcare information."
    }]

    # Add uploaded image.
    if image_filepath:
        content.append(_image_content(image_filepath))

    # Maximum total images allowed: 3.
    if video_filepath:
        remaining_slots = 3 - sum(
            1 for item in content if item["type"] == "image_url"
        )

        if remaining_slots > 0:
            video_frames = _video_frame_content(video_filepath)
            content.extend(video_frames[:remaining_slots])

    recent = []
    for item in (history or [])[-12:]:
        if isinstance(item, dict) and item.get("role") in ("user", "assistant") and isinstance(item.get("content"), str):
            recent.append({"role": item["role"], "content": item["content"][:4000]})

    response = client.chat.completions.create(
        model=MODEL_NAME,
        messages=[
            {
                "role": "system",
                "content": SYSTEM_PROMPT + "\n" + {
                    "hi-IN": "Reply in Hindi using Devanagari.",
                    "as-IN": "Reply in Assamese using Assamese script.",
                    "bn-IN": "Reply in Bengali using Bengali script.",
                    "en-IN": "Reply in English."
                }.get(language_hint, "")
            }
        ] + recent + [
            {
                "role": "user",
                "content": content
            }
        ],
        temperature=0.3,
        max_tokens=250
    )

    reply = response.choices[0].message.content

    return reply or "I couldn't generate a response. Please try again."