# TraceX Classroom (local-first MVP)

## Included
- Protected /classroom page in the existing Next.js Pages Router application.
- Browser-side PDF, PPTX, DOCX, TXT, Markdown and CSV text extraction (20 MB maximum).
- Local Ollama integration at http://127.0.0.1:11434.
- Optional Chrome on-device Prompt API provider for compatible desktop Chrome installations.
- Optional Chrome on-device Prompt API provider on eligible desktop Chrome installations; no cloud inference endpoint.
- Local-AI lesson plan generation, lesson navigation, concept-flow diagrams and optional equations.
- Full-screen whiteboard with four writing-style choices.
- Browser SpeechSynthesis narration, voice/speed selection, stop and auto-advance.
- Typed questions, optional browser Web Speech Recognition input, and local-model answer evaluation.
- No Groq/OpenAI inference call from Classroom and no upload of the original document to TraceX servers.

## Start locally
1. Install Ollama from https://ollama.com/
2. Run: ollama pull qwen2.5:3b
3. Ensure Ollama is running.
4. In PowerShell, set Ollama browser origins with: $env:OLLAMA_ORIGINS="http://localhost:3000,https://tracex-gdbl.vercel.app". Quit and reopen Ollama. For a permanent user-level setting, use [Environment]::SetEnvironmentVariable("OLLAMA_ORIGINS", "http://localhost:3000,https://tracex-gdbl.vercel.app", "User"), then quit and reopen Ollama.
5. Open /classroom, select Local Ollama and press Test Ollama to list installed models. Or select Chrome on-device AI and use Check Chrome AI.

Do not set OLLAMA_ORIGINS=* on a public or shared computer. Allow only origins you control. A deployed TraceX page calls the Ollama process on the student's own computer, not a remote cloud model. Browser mixed-content/CORS/security policies may block this connection on some devices.

## Slide-aware chat and simulations (preview branch)

- Classroom chat routes requests to chat answers, new lesson slides, edits to an existing slide, explicit slide deletion, or simulation actions.
- The agent receives the current slide, lesson outline, current simulation parameters and uploaded source excerpt before choosing an action.
- Explicit simulation requests ask whether to place the simulator on the current slide or create a new slide when placement is not specified.
- The interactive simulation library includes RC capacitor charging, RC low-pass frequency response, and series RLC resonance. Component values and operating conditions are adjustable; outputs and plots are calculated deterministically in the browser. "Save settings to slide" stores selected values in the current lesson state.
- The active lesson, extracted source text, slide edits, simulation settings and selected slide are auto-saved to this browser localStorage. They remain on this device/browser profile and are not synced across devices. Removing the uploaded material clears the saved draft.
- Simulation coverage is explicit: unsupported simulation families are clarified rather than rendered as fake or generic simulations.

## File ingestion and limits

Classroom accepts multiple source files in one selection and combines their extracted text in selection order. The current limits are:

| Type | Per-file limit |
|---|---:|
| PDF | 30 MB |
| PPTX / DOCX | 25 MB |
| TXT / MD / CSV | 10 MB |
| SRT / VTT transcript | 10 MB |
| MP4 / MOV / M4V / WEBM / MP3 / WAV / M4A | 500 MB |
| Combined original files | 1 GB |
| Number of files | 20 |
| Combined extracted text | 300,000 characters |

PDF, PPTX, DOCX, text and subtitle parsing run in the browser. Subtitle timestamps are removed before lesson generation. Video/audio transcription and OCR for image-only PDFs use the optional local companion service in `scripts/classroom-media`. MP4 is not treated as readable until local Whisper transcription succeeds.

### Enable local OCR and media transcription

1. Install Python 3.10+, FFmpeg, and (for scanned PDFs) Tesseract OCR.
2. Open `scripts/classroom-media` and follow its README to create a virtual environment and install `requirements.txt`.
3. Start the companion with Uvicorn on `127.0.0.1:8765`.
4. Add the exact TraceX origin to `TRACEX_ALLOWED_ORIGINS` before starting the service.
5. Keep the companion terminal open while processing scanned PDFs or audio/video.

The first Whisper transcription downloads the selected model (default: `small`) and may take time. Model size trades speed and memory for recognition quality. The companion processes files locally and deletes its temporary upload after processing.

### Extraction limitations

- Scanned PDFs use OCR only when the PDF has no selectable text. Mixed PDFs with both selectable text and image-only pages may need a future per-page OCR pass.
- OCR accuracy depends on scan quality, rotation, language packs and Tesseract configuration. Handwriting recognition is not guaranteed.
- PPTX and DOCX extract document text; embedded images, charts and diagrams are not interpreted.
- Legacy .ppt files are unsupported; save as .pptx.
- Video transcription extracts speech, not visual scene descriptions, on-screen text or slide content.
- The local media companion is optional. Without it, text documents and supplied SRT/VTT transcripts still work; scanned PDF OCR and direct media transcription show a setup message.
- The combined extracted text is capped at 300,000 characters before it is sent to the selected local AI provider.

## Privacy and security
- Classroom sends extracted material text only to the local Ollama process on the same computer when generating a lesson.
- Do not expose Ollama's port to the public internet.
- The page is protected by the existing global ProtectedRoute.
- Classroom does not use the existing TraceX/Groq AI endpoint.
- Chrome on-device AI is available only on supported desktop Chrome versions and eligible devices. Chrome currently documents a minimum 16 GB RAM / 4+ CPU cores or GPU with more than 4 GB VRAM, and approximately 22 GB free space for the model download. It is not currently supported on Chrome for Android or iOS. See https://developer.chrome.com/docs/ai/prompt-api for current availability.
- Chrome on-device AI runs through Chrome's built-in on-device model when supported. Chrome documents desktop-only availability and hardware/storage requirements; check its current developer documentation before relying on this provider: https://developer.chrome.com/docs/ai/prompt-api

## Next steps
- OCR for scanned PDFs and image understanding for slides.
- Domain-specific, validated circuit/graph/block-diagram renderers.
- Fully local speech-to-text and Piper voice packaging.
- Automated tests and device capability benchmarks.
- Separate production audit of Firestore rules and backend authorization.
