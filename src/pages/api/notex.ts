import dns from "node:dns/promises";
import net from "node:net";
import type { NextApiRequest, NextApiResponse } from "next";
import { getApiBaseUrl } from "@/lib/tracex";
import { checkInMemoryRateLimit, isValidPublicWebUrl } from "@/lib/security";

const MAX_TEXT = 40_000;
const MAX_FETCH_BYTES = 512 * 1024;
const MAX_REDIRECTS = 2;

export function isPrivateOrReservedIp(ip: string): boolean {
  const clean = ip.toLowerCase().replace(/^\[|\]$/g, "");
  // Handle IPv4-mapped IPv6 addresses like ::ffff:127.0.0.1
  if (clean.startsWith("::ffff:")) {
    return isPrivateOrReservedIp(clean.slice("::ffff:".length));
  }
  const version = net.isIP(clean);
  if (version === 4) {
    const parts = clean.split(".").map(Number);
    if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = parts;
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) || // Carrier-grade NAT
      (a === 169 && b === 254) || // Link-local / cloud metadata
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0 && parts[2] === 2) ||
      a >= 224 // Multicast / reserved
    );
  }
  if (version === 6) {
    return (
      clean === "::" ||
      clean === "::1" ||
      clean.startsWith("fc") ||
      clean.startsWith("fd") || // ULA
      clean.startsWith("fe80:") ||
      clean.startsWith("fe8") ||
      clean.startsWith("fe9") ||
      clean.startsWith("fea") ||
      clean.startsWith("feb") || // Link-local
      clean.startsWith("ff") // Multicast
    );
  }
  return true;
}

async function assertSafePublicHost(urlString: string): Promise<URL> {
  if (!isValidPublicWebUrl(urlString)) {
    throw new Error("Only valid public http/https web URLs are allowed.");
  }
  const parsed = new URL(urlString);
  if (net.isIP(parsed.hostname.replace(/^\[|\]$/g, ""))) {
    if (isPrivateOrReservedIp(parsed.hostname)) {
      throw new Error("Private or reserved IP addresses are blocked.");
    }
    return parsed;
  }

  let addresses: Array<{ address: string }>;
  try {
    addresses = await dns.lookup(parsed.hostname, { all: true, verbatim: true });
  } catch {
    throw new Error("Could not resolve host for the provided URL.");
  }
  if (!addresses.length || addresses.some((entry) => isPrivateOrReservedIp(entry.address))) {
    throw new Error("URL resolves to a private or reserved network address.");
  }
  return parsed;
}

async function fetchPublicTextSafely(initialUrl: string): Promise<string> {
  let currentUrl = initialUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const safeUrl = await assertSafePublicHost(currentUrl);
    const response = await fetch(safeUrl.toString(), {
      redirect: "manual",
      signal: AbortSignal.timeout(8000),
      headers: { "User-Agent": "TraceX-NoteX/1.1" },
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location || hop === MAX_REDIRECTS) {
        throw new Error("Too many or invalid redirects.");
      }
      currentUrl = new URL(location, safeUrl).toString();
      continue;
    }

    if (!response.ok) {
      throw new Error(`Could not fetch URL (HTTP ${response.status}).`);
    }

    const contentType = (response.headers.get("content-type") || "").toLowerCase();
    if (
      contentType &&
      !contentType.includes("text/") &&
      !contentType.includes("application/xhtml") &&
      !contentType.includes("application/json")
    ) {
      throw new Error("URL must return a web page or plain-text document.");
    }

    const reader = response.body?.getReader();
    if (!reader) return "";
    const chunks: Uint8Array[] = [];
    let total = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_FETCH_BYTES) {
        await reader.cancel();
        break;
      }
      chunks.push(value);
    }
    const merged = Buffer.concat(chunks.map((c) => Buffer.from(c)));
    return merged.toString("utf8");
  }

  throw new Error("Too many redirects.");
}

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
    const cards = keySentences.slice(0, 6).map((sentence, idx) => ({
      q: `What does your source note state about "${keywords[idx] || "this concept"}"?`,
      a: sentence,
    }));
    if (cards.length === 0) cards.push({ q: "Core note excerpt", a: text.slice(0, 240) });
    return {
      content: cards.map((c) => `Q: ${c.q}\nA: ${c.a}`).join("\n\n"),
      structured: cards,
    };
  }

  if (mode === "mcq") {
    const questions = keySentences.slice(0, 4).map((sentence, idx) => {
      const correct = keywords[idx] || keywords[0] || "concept";
      const distractors = keywords.filter((k) => k !== correct).slice(0, 3);
      while (distractors.length < 3) distractors.push(`option ${distractors.length + 1}`);
      const options = [correct, ...distractors].sort();
      const blanked = sentence.replace(new RegExp(`\\b${correct}\\b`, "i"), "_____");
      return {
        question:
          blanked === sentence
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
    const qa = keySentences.slice(0, 5).map(
      (s, i) => `Q${i + 1}: Explain the point regarding "${keywords[i] || "the text"}".\nA: ${s}`
    );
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

  return {
    content: ["Structured Study Notes", "", ...keySentences.map((s, i) => `${i + 1}. ${s}`)].join("\n"),
  };
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed." });
  }

  const clientIp =
    (typeof req.headers["x-forwarded-for"] === "string"
      ? req.headers["x-forwarded-for"].split(",")[0].trim()
      : req.socket.remoteAddress) || "unknown";

  const limit = checkInMemoryRateLimit(`notex:${clientIp}`, 30, 5 * 60 * 1000);
  if (!limit.allowed) {
    res.setHeader("Retry-After", String(limit.retryAfterSeconds));
    return res.status(429).json({ error: "Too many NoteX requests. Please slow down." });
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
    try {
      const rawHtml = await fetchPublicTextSafely(url.trim());
      sourceText = rawHtml
        .replace(/<script[\s\S]*?<\/script>/gi, " ")
        .replace(/<style[\s\S]*?<\/style>/gi, " ")
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, MAX_TEXT);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Failed to fetch URL.";
      return res.status(400).json({ error: message });
    }
  }

  if (!sourceText) {
    return res.status(400).json({ error: "Provide study text or a valid web URL." });
  }
  if (sourceText.length > MAX_TEXT) {
    sourceText = sourceText.slice(0, MAX_TEXT);
  }

  let backendNote = "";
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
      } else {
        const errBody = (await backendRes.json().catch(() => ({}))) as { error?: string };
        backendNote = errBody.error || `AI backend returned HTTP ${backendRes.status}.`;
      }
    } catch {
      backendNote = "AI backend unreachable; fell back to local extractive mode.";
    }
  }

  const aiOnlyModes = new Set(["paraphrase", "explain", "translate"]);
  if (aiOnlyModes.has(mode)) {
    return res.status(503).json({
      success: false,
      engine: "unconfigured",
      error:
        backendNote ||
        "This NoteX mode requires an AI provider. Configure GROQ_API_KEY in tracex-be and set NEXT_PUBLIC_API_URL.",
    });
  }

  const localResult = localExtractiveProcess(sourceText, mode);
  return res.status(200).json({
    success: true,
    engine: "local-extractive",
    notice: backendNote || undefined,
    mode,
    ...localResult,
  });
}
