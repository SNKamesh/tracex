import crypto from "node:crypto";
import type { NextApiRequest, NextApiResponse } from "next";
import nodemailer from "nodemailer";
import { checkInMemoryRateLimit, escapeHtml } from "@/lib/security";

type OtpEntry = {
  hash: string;
  salt: string;
  expiresAt: number;
  attempts: number;
};

const OTP_TTL_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const globalOtp = globalThis as typeof globalThis & {
  __tracexEmailOtps?: Map<string, OtpEntry>;
};
const otpStore = globalOtp.__tracexEmailOtps ?? new Map<string, OtpEntry>();
globalOtp.__tracexEmailOtps = otpStore;

function hashOtp(otp: string, salt: string): string {
  return crypto.createHmac("sha256", salt).update(otp).digest("hex");
}

function safeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "hex");
  const bufB = Buffer.from(b, "hex");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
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

  const { action = "send", email, otp } = (req.body || {}) as {
    action?: "send" | "verify";
    email?: string;
    otp?: string;
  };

  const normalizedEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
  if (!EMAIL_RE.test(normalizedEmail) || normalizedEmail.length > 254) {
    return res.status(400).json({ error: "Enter a valid email address." });
  }

  const limit = checkInMemoryRateLimit(`email-otp:${clientIp}:${action}`, 8, 10 * 60 * 1000);
  if (!limit.allowed) {
    res.setHeader("Retry-After", String(limit.retryAfterSeconds));
    return res.status(429).json({
      error: `Too many OTP requests. Please wait ${limit.retryAfterSeconds}s and try again.`,
    });
  }

  if (action === "verify") {
    const code = typeof otp === "string" ? otp.trim() : "";
    if (!/^\d{6}$/.test(code)) {
      return res.status(400).json({ error: "Enter a valid 6-digit verification code." });
    }

    const record = otpStore.get(normalizedEmail);
    if (!record) {
      return res.status(400).json({ error: "No pending verification code found. Request a new code." });
    }

    if (Date.now() > record.expiresAt) {
      otpStore.delete(normalizedEmail);
      return res.status(400).json({ error: "Verification code expired. Request a new code." });
    }

    if (record.attempts >= MAX_ATTEMPTS) {
      otpStore.delete(normalizedEmail);
      return res.status(429).json({ error: "Too many incorrect attempts. Request a new code." });
    }

    const candidateHash = hashOtp(code, record.salt);
    if (!safeEqualHex(candidateHash, record.hash)) {
      record.attempts += 1;
      return res.status(400).json({ error: "Invalid verification code." });
    }

    otpStore.delete(normalizedEmail);
    return res.status(200).json({ success: true, verified: true });
  }

  if (!process.env.GMAIL_USER || !process.env.GMAIL_APP_PASSWORD) {
    return res.status(503).json({
      error:
        "Email OTP service is not configured. Set GMAIL_USER and GMAIL_APP_PASSWORD, or verify via Firebase email link.",
    });
  }

  const code = String(crypto.randomInt(100000, 1000000));
  const salt = crypto.randomBytes(16).toString("hex");
  otpStore.set(normalizedEmail, {
    hash: hashOtp(code, salt),
    salt,
    expiresAt: Date.now() + OTP_TTL_MS,
    attempts: 0,
  });

  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: {
      user: process.env.GMAIL_USER,
      pass: process.env.GMAIL_APP_PASSWORD,
    },
  });

  try {
    const safeCode = escapeHtml(code);
    await transporter.sendMail({
      from: `"TraceX" <${process.env.GMAIL_USER}>`,
      to: normalizedEmail,
      subject: "Your TraceX Verification Code",
      text: `Your TraceX verification code is ${code}. It expires in 10 minutes. Do not share this code.`,
      html: `
        <div style="font-family:Inter,system-ui,sans-serif;max-width:420px;margin:auto;padding:32px;background:#0a0a0a;border:1px solid #262626;border-radius:16px;color:#f5f5f5;">
          <h2 style="color:#D17A55;margin:0 0 8px;">TraceX</h2>
          <p style="color:#a3a3a3;margin:0 0 20px;font-size:14px;">Your email verification code is:</p>
          <div style="font-size:36px;font-weight:800;letter-spacing:10px;color:#ffffff;margin:16px 0;">${safeCode}</div>
          <p style="color:#737373;font-size:12px;margin:20px 0 0;">Expires in 10 minutes. Do not share this code with anyone.</p>
        </div>
      `,
    });
    return res.status(200).json({ success: true });
  } catch (err) {
    console.error("Email OTP send error:", err instanceof Error ? err.message : err);
    otpStore.delete(normalizedEmail);
    return res.status(500).json({ error: "Failed to send verification email." });
  }
}