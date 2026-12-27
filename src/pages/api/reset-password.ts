import type { NextApiRequest, NextApiResponse } from "next";

// Unauthenticated password resets are a critical account-takeover vulnerability.
// TraceX delegates password recovery strictly to Firebase Authentication's signed reset links.
export default function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed." });
  }

  return res.status(410).json({
    error:
      "Direct password reset is disabled for security. Use Firebase Auth sendPasswordResetEmail from the Sign In screen.",
  });
}