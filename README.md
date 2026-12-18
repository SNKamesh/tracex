# TraceX

TraceX is a student-focused study and productivity web application. It brings study tools and learning workflows into one place, with an emphasis on keeping the interface straightforward and the tools practical.

## What is included

- **Study workspace:** dashboard, study sessions and study plans.
- **Classroom:** turn supported study documents into structured lessons using a local AI model.
- **Interactive learning board:** lesson navigation, equations, concept diagrams and supported circuit simulations.
- **Learning support:** browser-based narration and a question panel for asking about the current material.
- **Other tools:** file conversion and distraction-blocking features.
- **Account and data services:** Firebase Authentication and Cloud Firestore.

Features and availability may vary between branches and deployments. The Classroom implementation is documented separately in [docs/CLASSROOM.md](docs/CLASSROOM.md).

## Technology

- Next.js (Pages Router)
- React and TypeScript
- Tailwind CSS
- Firebase Authentication and Cloud Firestore
- Ollama for local language-model inference
- PDF.js for PDF text extraction

## Run locally

### Requirements

- Node.js and npm
- A Firebase project with Authentication and Cloud Firestore configured

### 1. Clone the repository

```bash
git clone https://github.com/SNKamesh/tracex.git
cd tracex
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure Firebase

Create a `.env.local` file in the project root and provide the Firebase web-app configuration:

```env
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
NEXT_PUBLIC_FIREBASE_APP_ID=
```

Use values from your own Firebase project. Do not commit private credentials or local environment files.

### 4. Start the development server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Local AI in Classroom

Classroom can use Ollama running on the same computer as the browser. This avoids sending lesson-generation requests to a hosted model API.

1. Install Ollama from [ollama.com](https://ollama.com/).
2. Download a model, for example:

   ```bash
   ollama pull qwen2.5:3b
   ```

3. Start Ollama and open TraceX's Classroom page.
4. Select **Local Ollama**, choose an installed model and use **Test Ollama**.

When accessing Classroom from a deployed HTTPS site, the browser must be allowed to contact the local Ollama service. Set `OLLAMA_ORIGINS` to the exact trusted TraceX origin(s), then fully restart Ollama. For example, for local development:

```text
OLLAMA_ORIGINS=http://localhost:3000
```

Do not use `OLLAMA_ORIGINS=*` or expose Ollama's port to the public internet. See [docs/CLASSROOM.md](docs/CLASSROOM.md) for the current setup, privacy notes and limitations.

## Document support

Classroom currently extracts text from PDF, PPTX, DOCX, TXT, Markdown and CSV files (up to 20 MB). Processing happens in the browser. The extracted text is sent to the local Ollama process only when a lesson is generated.

Scanned PDFs, embedded images and diagrams are not interpreted by the current text-extraction workflow. OCR and image understanding are not included.

## Development

Build the production application with:

```bash
npm run build
```

## Project status

TraceX is under active development. Some tools and integrations are still evolving. This repository's documentation describes the implementation available on the checked-out branch; preview deployments may contain changes that are not yet part of the default branch.

## Contributing

Issues and focused pull requests are welcome. When reporting a problem, include the affected page, steps to reproduce it, browser details and any relevant console error. Avoid including API keys, personal data or private study documents in issue reports.
