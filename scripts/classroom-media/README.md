# TraceX Local Media Service

Optional localhost companion for scanned-PDF OCR and audio/video transcription in TraceX Classroom.

## Requirements

- Python 3.10+
- Tesseract OCR installed and available on PATH (for scanned PDFs)
- FFmpeg available on PATH (required by faster-whisper for media decoding)
- Enough disk space for the selected Whisper model; the first transcription downloads it

## Install

```powershell
cd scripts/classroom-media
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

Install Tesseract OCR for Windows separately and add its install directory to PATH. Install FFmpeg and add its `bin` directory to PATH. Restart the terminal after updating PATH.

## Run

From this directory:

```powershell
$env:TRACEX_ALLOWED_ORIGINS="http://localhost:3000,https://tracex-gdbl.vercel.app,https://tracex-gdbl-git-feature-classroom-ai-40e20e-snkameshs-projects.vercel.app"
$env:TRACEX_WHISPER_MODEL="small"
$env:TRACEX_WHISPER_DEVICE="cpu"
$env:TRACEX_WHISPER_COMPUTE_TYPE="int8"
uvicorn app:app --host 127.0.0.1 --port 8765
```

Keep this terminal open while using OCR or transcription. The service binds to loopback only; do not bind it to 0.0.0.0 or expose port 8765 publicly. Add only the exact TraceX origins you trust to `TRACEX_ALLOWED_ORIGINS`.

## Supported operations

- `POST /ocr`: OCR for PDF files, up to 80 pages per file.
- `POST /transcribe`: local Whisper transcription for MP4, MOV, M4V, WEBM, MP3, WAV and M4A.
- `GET /health`: local service health check.

Whisper model choices include `tiny`, `base`, `small` and larger variants. Larger models generally improve accuracy but require more memory and processing time. The default is `small` on CPU with int8 quantization.

The service temporarily writes the selected file to a system temporary file and deletes it after processing. It does not retain a media library. The first transcription may download the Whisper model. This is local processing after setup; model download itself requires internet access.
