import os
import re
import tempfile
import shutil
import subprocess
import sys
from pathlib import Path
from urllib.error import URLError
from urllib.request import Request, urlopen
from xml.sax.saxutils import escape

from dotenv import load_dotenv

load_dotenv()

AZURE_VOICES = {
    "hi-IN": {"male": "hi-IN-KunalNeural", "female": "hi-IN-SwaraNeural"},
    "as-IN": {"male": "as-IN-PriyomNeural", "female": "as-IN-YashicaNeural"},
    "bn-IN": {"male": "bn-IN-BashkarNeural", "female": "bn-IN-TanishaaNeural"},
    "en-IN": {"male": "en-IN-ArjunNeural", "female": "en-IN-NeerjaNeural"},
}


def detect_locale(text, hint="auto"):
    if hint in AZURE_VOICES:
        return hint
    if re.search(r"[ৰৱ]", text) or re.search(r"(মই|আৰু|হৈছে|আপুনি|লাগিছে|কেনেকৈ)", text):
        return "as-IN"
    if re.search(r"[\u0980-\u09FF]", text):
        return "bn-IN"
    if re.search(r"[\u0900-\u097F]", text) or re.search(
        r"\b(mujhe|dard|bukhar|khansi|kaise|kyun|hai|hain|mera|meri|raha|rahi)\b", text, re.I
    ):
        return "hi-IN"
    return "en-IN"


def mac_hindi_audio(text):
    """Render Hindi locally using the installed macOS Hindi voice."""
    if sys.platform != "darwin" or not Path("/usr/bin/say").is_file():
        raise ValueError("Local Hindi speech requires macOS.")
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        ffmpeg = next((str(p) for p in (Path("/opt/homebrew/bin/ffmpeg"), Path("/usr/local/bin/ffmpeg")) if p.is_file()), None)
    if not ffmpeg:
        raise ValueError("Install ffmpeg to enable local Hindi audio.")
    with tempfile.TemporaryDirectory() as folder:
        aiff = str(Path(folder) / "speech.aiff")
        subprocess.run(
            ["/usr/bin/say", "-v", "Lekha", "-o", aiff],
            input=text[:4000].encode("utf-8"), check=True, timeout=45,
            stdout=subprocess.DEVNULL, stderr=subprocess.PIPE,
        )
        if not Path(aiff).is_file() or Path(aiff).stat().st_size < 8192:
            raise ValueError("macOS did not generate Hindi audio. Check the installed Hindi voice.")
        result = subprocess.run(
            [ffmpeg, "-hide_banner", "-loglevel", "error", "-i", aiff,
             "-f", "mp3", "pipe:1"],
            check=True, timeout=30, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
        )
        if len(result.stdout) < 1000:
            raise ValueError("Local Hindi audio was empty.")
        return result.stdout


def generate_voice_audio(text, voice_style="auto", language="auto", input_text=""):
    if not text or not text.strip():
        raise ValueError("No text to speak.")
    locale = detect_locale(input_text or text, language)
    key = os.getenv("AZURE_SPEECH_KEY")
    region = os.getenv("AZURE_SPEECH_REGION")
    if not key or not region:
        if locale == "hi-IN" and sys.platform == "darwin":
            return mac_hindi_audio(text)
        raise ValueError("Set AZURE_SPEECH_KEY and AZURE_SPEECH_REGION in .env.")
    if not re.fullmatch(r"[a-z0-9-]+", region):
        raise ValueError("Invalid Azure speech region.")
    if not text or not text.strip():
        raise ValueError("No text to speak.")
    locale = detect_locale(input_text or text, language)
    gender = "female" if voice_style == "female" else "male"
    voice = AZURE_VOICES[locale][gender]
    ssml = (f'<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" '
            f'xml:lang="{locale}"><voice name="{voice}">{escape(text[:4000])}</voice></speak>')
    request = Request(
        f"https://{region}.tts.speech.microsoft.com/cognitiveservices/v1",
        data=ssml.encode("utf-8"),
        headers={"Ocp-Apim-Subscription-Key": key, "Content-Type": "application/ssml+xml",
                 "X-Microsoft-OutputFormat": "audio-16khz-128kbitrate-mono-mp3",
                 "User-Agent": "Carely"},
        method="POST",
    )
    try:
        with urlopen(request, timeout=30) as response:
            return response.read()
    except (URLError, TimeoutError, OSError):
        if locale == "hi-IN" and sys.platform == "darwin":
            return mac_hindi_audio(text)
        raise


def convert_text_to_doctor_audio(text, voice_style="auto", language="auto", input_text=""):
    audio = generate_voice_audio(text, voice_style, language, input_text)
    with tempfile.NamedTemporaryFile(suffix=".mp3", delete=False) as output:
        output.write(audio)
        return output.name
