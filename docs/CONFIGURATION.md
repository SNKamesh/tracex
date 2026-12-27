# TraceX Configuration & External Requirements

This document lists environment variables, credentials, and external infrastructure required for optional features that cannot be completed without secrets or platform accounts.

## Frontend (`tracex`)

### Required for Core Auth & Firestore
- `NEXT_PUBLIC_FIREBASE_API_KEY`
- `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`
- `NEXT_PUBLIC_FIREBASE_PROJECT_ID`
- `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`
- `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`
- `NEXT_PUBLIC_FIREBASE_APP_ID`

### Server-side Next.js API Routes (pick one Firebase Admin option)
- `FIREBASE_SERVICE_ACCOUNT` (JSON string), OR
- `GOOGLE_APPLICATION_CREDENTIALS` (file path), OR
- `FIREBASE_PROJECT_ID` + `FIREBASE_CLIENT_EMAIL` + `FIREBASE_PRIVATE_KEY`

### Backend URL
- `NEXT_PUBLIC_API_URL` (e.g., `http://localhost:5000` or deployed `tracex-be` URL)

### Optional OTP Delivery
- Email OTP (`/api/send-otp`): `GMAIL_USER`, `GMAIL_APP_PASSWORD`
  - When absent, email signup falls back cleanly to Firebase Auth email/password creation.
- SMS OTP (`/api/auth`): `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER`
  - Alternatively, enable Phone Authentication in Firebase Console (used by the Phone OTP UI flow).

## Backend (`tracex-be`)

See `tracex-be/.env.example`:
- `PORT` (default `5000`)
- `CLIENT_URL` / `CORS_ORIGIN` (comma-separated allowed origins)
- Firebase Admin credentials (`FIREBASE_SERVICE_ACCOUNT` or `FIREBASE_PROJECT_ID`/`FIREBASE_CLIENT_EMAIL`/`FIREBASE_PRIVATE_KEY`)
- `GROQ_API_KEY` (free tier available at https://console.groq.com) — enables live AI generation in NoteX Bot; server boots safely without it and returns `503`.
- `GROQ_MODEL` (default `llama-3.1-8b-instant`)
- `GROQ_TIMEOUT_MS` (default `60000`)

### Converter System Binaries (Docker installs most of these automatically)
- `sharp` (bundled Node library — Images always work)
- `zip` / `unzip` (Archive extraction)
- `libreoffice` (`soffice`) — Office/document conversions
- `poppler-utils` (`pdftotext`, `pdftoppm`, `pdfunite`, `pdfseparate`) — PDF text/images/merge/split
- `ghostscript` (`gs`) — PDF compression
- `ffmpeg` — Audio/video conversions and video-to-GIF
- Optional for OCR / HEIC: `tesseract-ocr`, `libheif-examples` (`heif-convert`)

## Features Requiring External Account Setup (Deferred Safely)
- **Apple / Facebook OAuth:** Enable providers in Firebase Console with Apple Developer Service ID / Meta App ID & Secret.
- **WebAuthn Passkeys:** Requires dedicated relying-party challenge verification backend and domain RP ID config.
- **Subscription Checkout (Pro / Supreme):** Requires Stripe or Razorpay credentials and signed server-side webhooks. Do NOT grant paid tiers from client state.
- **Real-time Group Voice/Video:** Requires a WebRTC signaling server + STUN/TURN relay (e.g., LiveKit, Agora, or coturn).
- **Audio Transcription & Image OCR:** Requires Whisper/STT API and `tesseract` installed on backend.
- **Classroom Module:** Explicitly protected and untouched.
