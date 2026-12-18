"""Optional local OCR and speech-to-text service for TraceX Classroom.

Runs only on 127.0.0.1. Original media is processed locally and is not uploaded
to TraceX or a hosted inference provider.
"""
from __future__ import annotations

import os
import tempfile
from pathlib import Path

import fitz
import pytesseract
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from PIL import Image

MAX_UPLOAD_BYTES = 500 * 1024 * 1024
MAX_PDF_PAGES = 80
ALLOWED_ORIGINS = [
    item.strip()
    for item in os.getenv(
        "TRACEX_ALLOWED_ORIGINS",
        "http://localhost:3000,https://tracex-gdbl.vercel.app,https://tracex-gdbl-git-feature-classroom-ai-40e20e-snkameshs-projects.vercel.app",
    ).split(",")
    if item.strip()
]

app = FastAPI(title="TraceX Local Media Service", version="1.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)


@app.get("/health")
def health():
    return {"status": "ok", "service": "tracex-local-media"}


async def save_upload(upload: UploadFile, suffix: str) -> Path:
    data = await upload.read(MAX_UPLOAD_BYTES + 1)
    if not data:
        raise HTTPException(400, "The selected file is empty.")
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(413, "Media service limit is 500 MB per file.")
    handle = tempfile.NamedTemporaryFile(delete=False, suffix=suffix)
    try:
        handle.write(data)
        return Path(handle.name)
    finally:
        handle.close()


@app.post("/ocr")
async def ocr_pdf(file: UploadFile = File(...)):
    if Path(file.filename or "").suffix.lower() != ".pdf":
        raise HTTPException(415, "OCR endpoint currently accepts PDF files.")
    path = await save_upload(file, ".pdf")
    try:
        document = fitz.open(path)
        if document.page_count > MAX_PDF_PAGES:
            raise HTTPException(413, f"PDF has {document.page_count} pages; OCR is limited to {MAX_PDF_PAGES} pages per file.")
        output = []
        for index, page in enumerate(document):
            pixmap = page.get_pixmap(matrix=fitz.Matrix(1.8, 1.8), alpha=False)
            image = Image.frombytes("RGB", [pixmap.width, pixmap.height], pixmap.samples)
            recognized = pytesseract.image_to_string(image)
            if recognized.strip():
                output.append(f"Page {index + 1}\n{recognized}")
        document.close()
        return {"text": "\n\n".join(output), "pages": len(output)}
    except HTTPException:
        raise
    except pytesseract.TesseractNotFoundError as exc:
        raise HTTPException(503, "Tesseract OCR is not installed or is not on PATH.") from exc
    except Exception as exc:
        raise HTTPException(422, f"Could not OCR this PDF: {exc}") from exc
    finally:
        path.unlink(missing_ok=True)


@app.post("/transcribe")
async def transcribe_media(file: UploadFile = File(...)):
    suffix = Path(file.filename or "media.bin").suffix.lower()
    if suffix not in {".mp4", ".mov", ".m4v", ".webm", ".mp3", ".wav", ".m4a"}:
        raise HTTPException(415, "Unsupported audio/video format.")
    path = await save_upload(file, suffix)
    try:
        from faster_whisper import WhisperModel

        model_name = os.getenv("TRACEX_WHISPER_MODEL", "small")
        device = os.getenv("TRACEX_WHISPER_DEVICE", "cpu")
        compute_type = os.getenv("TRACEX_WHISPER_COMPUTE_TYPE", "int8")
        model = WhisperModel(model_name, device=device, compute_type=compute_type)
        segments, info = model.transcribe(str(path), vad_filter=True, beam_size=3)
        lines = [segment.text.strip() for segment in segments if segment.text.strip()]
        text = "\n".join(lines)
        if not text:
            raise HTTPException(422, "No speech was detected in this media file.")
        return {"text": text, "language": info.language, "duration": info.duration, "model": model_name}
    except HTTPException:
        raise
    except ImportError as exc:
        raise HTTPException(503, "Install faster-whisper to enable local speech transcription.") from exc
    except Exception as exc:
        raise HTTPException(422, f"Could not transcribe this media: {exc}") from exc
    finally:
        path.unlink(missing_ok=True)
