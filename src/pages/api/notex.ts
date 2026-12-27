import type { NextApiRequest, NextApiResponse } from "next";
import { getApiBaseUrl } from "@/lib/tracex";
import { isValidPublicWebUrl } from "@/lib/security";

const MAX_TEXT = 40_000;

function splitSentences(text: string): string[] {
  return text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 20);
}

function topKeywords(text: string, limit = 8): string[] {
  const stop = new Set([
    "the", "and", "for", "that", "this", "with", "from", "are", "was", "were",
    "have", "has", "had", "not", "but", "you", "your", "can", "will", "into",
    "about", "more", "than", "then", "also", "been", "they", "their", "them",
    "which", "when", "where", "what", "who", "how", "why", "its", "such", "may",
    "used", "using", "each", "other", "over", "most", "some", "only", "like",
  ]);
  const counts = new Map<string, number>();
  const words = text.toLowerCase().match(/[a-z]{4,}/g) || [];
  for (const w of words) {
    if (stop.has(w)) continue;
    counts.set(w, (counts.get(w) || 0) + 1);
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([word]) => word);
}

function localExtractiveProcess(
  text: string,
  mode: string
): { content: string; structured?: unknown } {
  const sentences = splitSentences(text);
  const keywords = topKeywords(text, 8);
  const keySentences = sentences.slice(0, 6);

  if (mode === "summary") {
    const overview = keySentences.slice(0, 2).join(" ") || text.slice(0, 280);
    const bullets = keySentences.slice(0, 5).map((s) => `- ${s}`).join("\n");
    return {
      content: `Overview\n${overview}\n\nKey Takeaways\n${bullets || `- ${text.slice(0, 200)}`}\n\nKey Terms\n${keywords.join(", ") || "None detected"}`,
    };
  }

  if (mode === "mindmap") {
    const root = keywords[0] ? keywords[0].toUpperCase() : "MAIN TOPIC";
    const branches = keywords.slice(1, 7).map((kw) => {
      const related = sentences.find((s) => s.toLowerCase().includes(kw));
      return {
        label: kw.charAt(0).toUpperCase() + kw.slice(1),
        detail: related ? related.slice(0, 120) : "Key concept extracted from source text",
      };
    });
    return {
      content: [root, ...branches.map((b) => `  - ${b.label}: ${b.detail}`)].join("\n"),
      structured: { root, branches },
    };
  }

  if (mode === "flashcards") {
    const cards = keySentences.slice(0, 6).map((sentence, idx) => {
      const kw = keywords[idx] || "this concept";
      return {
        q: `What does your source note state about "${kw}"?`,
        a: sentence,
      };
    });
    if (cards.length === 0) {
      cards.push({ q: "Core note excerpt", a: text.slice(0, 240) });
    }
    return {
      content: cards.map((c) => `Q: ${c.q}\nA: ${c.a}`).join("\n\n"),
      structured: cards,
    };
  }

  if (mode === "mcq") {
    const questions = keySentences.slice(0, 4).map((sentence, idx) => {
      const correct = keywords[idx] || keywords[0] || "concept";
      const distractors = keywords.filter((k) => k !== correct).slice(0, 3);
      while (distractors.length < 3) {
        distractors.push(`option ${distractors.length + 1}`);
      }
      const options = [correct, ...distractors].sort();
      const blanked = sentence.replace(new RegExp(`\\b${correct}\\b`, "i"), "_____");
      return {
        question: blanked === sentence
          ? `Which key term best matches: "${sentence.slice(0, 120)}"?`
          : `Fill in the blank: ${blanked}`,
        options,
        answer: correct,
      };
    });
    return {
      content: questions
        .map(
          (q, i) =>
            `${i + 1}. ${q.question}\n${q.options.map((o, j) => `   ${String.fromCharCode(65 + j)}. ${o}`).join("\n")}\n   Answer: ${q.answer}`
        )
        .join("\n\n"),
      structured: questions,
    };
  }

  if (mode === "qa") {
    const qa = keySentences.slice(0, 5).map((s, i) => `Q${i + 1}: Explain the point regarding "${keywords[i] || "the text"}".\nA: ${s}`);
    return { content: qa.join("\n\n") || text.slice(0, 300) };
  }

  if (mode === "revision") {
    return {
      content: [
        "Topic Revision Sheet",
        "",
        "Core Keywords",
        keywords.map((k) => `- ${k}`).join("\n") || "- Provide longer text to extract keywords",
        "",
        "Essential Points",
        keySentences.map((s) => `- ${s}`).join("\n") || `- ${text.slice(0, 250)}`,
        "",
        "Quick Self-Check",
        keywords.slice(0, 3).map((k) => `- Can I define and apply "${k}" without looking at my notes?`).join("\n"),
      ].join("\n"),
    };
  }

  if (mode === "notes") {
    return {
      content: [
        "Structured Study Notes",
        "",
        ...keySentences.map((s, i) => `${i + 1}. ${s}`),
      ].join("\n"),
    };
  }

  return {
    content:
      "This mode (AI paraphrasing, deep explanations, or translation) requires a live AI provider. " +
      "Set GROQ_API_KEY on tracex-be and NEXT_PUBLIC_API_URL on the frontend to enable full AI generation.",
  };
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed." });
  }

  const {
    text = "",
    url = "",
    mode = "summary",
    targetLanguage = "",
  } = (req.body || {}) as {
    text?: string;
    url?: string;
    mode?: string;
    targetLanguage?: string;
  };

  let sourceText = typeof text === "string" ? text.trim() : "";

  if (url && typeof url === "string" && url.trim()) {
    if (!isValidPublicWebUrl(url.trim())) {
      return res.status(400).json({
        error: "Only valid public http/https web URLs are allowed.",
      });
    }
    try {
      const fetched = await fetch(url.trim(), {
        signal: AbortSignal.timeout(8000),
        headers: { "User-Agent": "TraceX-NoteX/1.0" },
      });
      if (!fetched.ok) {
        return res.status(502).json({ error: `Could not fetch URL (HTTP ${fetched.status}).` });
      }
      const html = await fetched.text();
      sourceText = html
        .replace(/<script[\s\S]*?<\/script>/gi, " ")
        .replace(/<style[\s\S]*?<\/style>/gi, " ")
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, MAX_TEXT);
    } catch {
      return res.status(502).json({ error: "Failed to retrieve content from the provided URL." });
    }
  }

  if (!sourceText) {
    return res.status(400).json({ error: "Provide study text or a valid web URL." });
  }

  if (sourceText.length > MAX_TEXT) {
    sourceText = sourceText.slice(0, MAX_TEXT);
  }

  // Try authenticated Groq backend first when Authorization header is present.
  const authorization = req.headers.authorization;
  if (authorization?.startsWith("Bearer ")) {
    try {
      const backendRes = await fetch(`${getApiBaseUrl()}/api/ai/notex/process`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: authorization,
        },
        body: JSON.stringify({
          documentText: sourceText,
          formatType: mode,
          targetLanguage,
        }),
        signal: AbortSignal.timeout(15_000),
      });

      if (backendRes.ok) {
        const data = (await backendRes.json()) as { data?: string };
        if (data.data) {
          return res.status(200).json({
            success: true,
            engine: "groq",
            mode,
            content: data.data,
          });
        }
      }
    } catch {
      // Fall through to honest local extractive mode.
    }
  }

  const aiOnlyModes = new Set(["paraphrase", "explain", "translate"]);
  if (aiOnlyModes.has(mode)) {
    return res.status(503).json({
      success: false,
      engine: "unconfigured",
      error:
        "This NoteX mode requires an AI provider. Configure GROQ_API_KEY in tracex-be (free tier available) and set NEXT_PUBLIC_API_URL.",
    });
  }

  const localResult = localExtractiveProcess(sourceText, mode);
  return res.status(200).json({
    success: true,
    engine: "local-extractive",
    mode,
    ...localResult,
  });
}
