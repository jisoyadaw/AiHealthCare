import os
from dotenv import load_dotenv
from groq import Groq

load_dotenv()
api_key = os.getenv("GROQ_API_KEY")
client = Groq(api_key=api_key, timeout=20.0, max_retries=0) if api_key else None


def transcribe_patient_voice(audio_filepath):
    """Transcribe an uploaded audio file. Browser audio is uploaded by the frontend."""
    if not audio_filepath:
        raise ValueError("No audio file was provided.")
    if client is None:
        raise ValueError("GROQ_API_KEY is missing from .env")

    with open(audio_filepath, "rb") as audio_file:
        result = client.audio.transcriptions.create(
            file=(os.path.basename(audio_filepath), audio_file),
            model=os.getenv("WHISPER_MODEL", "whisper-large-v3"),
        )
    return result.text.strip()
