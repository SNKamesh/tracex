import type { NextApiRequest, NextApiResponse } from "next";
import { getApiBaseUrl } from "@/lib/tracex";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method === "GET") {
    const backendUrl = getApiBaseUrl();
    try {
      const response = await fetch(`${backendUrl}/api/convert/capabilities`, {
        signal: AbortSignal.timeout(3000),
      });
      if (!response.ok) {
        return res.status(502).json({
          available: false,
          error: "Conversion backend returned an unexpected status.",
        });
      }
      const data = await response.json();
      return res.status(200).json({ available: true, ...data });
    } catch {
      return res.status(503).json({
        available: false,
        error:
          "Conversion backend is unreachable. Start tracex-be or configure NEXT_PUBLIC_API_URL.",
      });
    }
  }

  if (req.method === "POST") {
    return res.status(400).json({
      error:
        "Submit file conversions directly to the TraceX conversion backend endpoint (/api/convert on NEXT_PUBLIC_API_URL).",
    });
  }

  res.setHeader("Allow", "GET, POST");
  return res.status(405).json({ error: "Method not allowed." });
}
