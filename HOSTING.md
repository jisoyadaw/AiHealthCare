# Hosting Carely on Render

1. Put the project files in a Git repository. Include render.yaml and
   requirements-hosting.txt. Keep .env, .venv, uploads and generated_audio out
   of the repository.
2. In Render, create a Blueprint from that repository using render.yaml.
3. Supply your GROQ_API_KEY in the Render environment settings.
   If using Azure voices, also add AZURE_SPEECH_KEY and AZURE_SPEECH_REGION.
4. Deploy. Open the onrender.com URL shown by Render on any device.

The free service can sleep after inactivity and take about a minute to wake.
The macOS local Hindi voice is unavailable on Render. Configure Azure for
server-generated Hindi speech; browser speech fallback depends on the device.
This is a learning demo. Avoid entering real patient data.
