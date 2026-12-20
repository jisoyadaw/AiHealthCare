# Carely — AI Healthcare Chatbot (local demo)

## Project files
- `main.py`: Flask web server and API
- `brain_of_doctor.py`: Groq text + image/video-frame analysis
- `voice_of_patient.py`: Groq Whisper transcription of uploaded/recorded audio
- `voice_of_doctor.py`: Deepgram text-to-speech
- `index.html`, `style.css`, `script.js`: same-origin frontend

## Setup (Mac, using uv)
1. Put all files in one folder, e.g. `~/Programming/Projects/AIHealthCare`.
2. Create a `.env` file by copying `.env.example`, then add your own API keys. Never publish `.env`.
3. In Terminal, enter that folder and run:
   ```bash
   uv init --bare
   uv add flask python-dotenv groq deepgram-sdk opencv-python
   ```
   If the folder already has `pyproject.toml`, skip `uv init --bare`.
4. Start the app:
   ```bash
   uv run app.py
   ```
5. Open http://127.0.0.1:5000

The frontend and backend are served from the same Flask server, so you do not need Live Server or CORS.

## Important checks
- The Groq model configured in `.env` must currently be available to your Groq account and support image input. If you get a model-not-found or unsupported-image error, set `GROQ_VISION_MODEL` to a vision-capable model currently listed in your Groq account.
- Voice output needs a valid Deepgram key. If TTS fails, the text response should still appear.
- Audio uploads are transcribed using Groq Whisper. Browser microphone recording uses the browser's MediaRecorder and is sent to the same endpoint.
- File upload cap is 25 MB per request. The backend deletes temporary patient uploads after processing, but generated audio is retained in `generated_audio/` so the player can load it.
- Chat history is stored in this browser's localStorage only. It is not synced to an account or encrypted medical record.
- This is a learning/demo project, not a medical device or emergency service. Do not enter sensitive patient information. For severe symptoms, seek urgent medical care.
- Before deployment, add authentication, rate limiting, CSRF/security controls as appropriate, secure upload scanning, HTTPS, retention/deletion controls, and a production WSGI server. Do not deploy Flask's development server publicly.

## Azure multilingual voice

Carely supports Azure Speech neural voices for Hindi, Assamese, Bengali and Indian English.
Choose male/female voice under Settings. Chat replies follow the current message
language automatically. The preview language selector controls only voice previews.
Detection uses the script and common Assamese words.

Add these values to your existing .env file using your Azure Speech resource:

```text
AZURE_SPEECH_KEY=your_speech_resource_key
AZURE_SPEECH_REGION=your_resource_region
```

Restart the Flask server and refresh the page. Use Settings → Preview voice to
check speech output. Voice input triggers spoken replies; typed input stays
silent until the speaker button is pressed. Azure Speech receives the reply
text to synthesize audio and may incur usage charges. Regional voice availability
can vary. Keep credentials private.


On macOS, Hindi audio can also be generated locally using the installed
Lekha Hindi voice and ffmpeg when Azure is unconfigured. Lekha is a female
voice. To use the selected Azure male voice (Kunal), configure Azure Speech.
The local fallback does not require an Azure key.
