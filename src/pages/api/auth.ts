import crypto from "node:crypto";
import type { NextApiRequest, NextApiResponse } from "next";
import { checkInMemoryRateLimit } from "@/lib/security";

type SuccessResponse = { status: "ok"; message: string };
type ErrorResponse = { error: string };
type OtpRecord = { hash: string; salt: string; expiresAt: number; attempts: number };

const OTP_TTL_MS = 5 * 60 * 1000;
const MAX_ATTEMPTS = 5;
const otpStore = new Map<string, OtpRecord>();

function otpKey(channel: "phone" | "email", target: string) {
  return `${channel}:${target.trim().toLowerCase()}`;
}

function hashOtp(code: string, salt: string) {
  return crypto.createHmac("sha256", salt).update(code).digest("hex");
}

function timingSafeHexEqual(a: string, b: string) {
  const bufA = Buffer.from(a, "hex");
  const bufB = Buffer.from(b, "hex");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

async function sendSmsOtp(phone: string, code: string) {
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const from = process.env.TWILIO_FROM_NUMBER;

  if (!accountSid || !authToken || !from) {
    return {
      sent: false,
      message:
        "SMS service is not configured. Set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM_NUMBER, or use Firebase Phone Authentication.",
    };
  }

  const body = new URLSearchParams({
    From: from,
    To: phone,
    Body: `Your TraceX OTP is ${code}. It expires in 5 minutes.`,
  });

  const response = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`,
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString("base64")}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body,
    }
  );

  if (!response.ok) {
    console.error("Twilio OTP delivery failed with status:", response.status);
    return { sent: false, message: "Failed to send SMS OTP. Please verify the phone number." };
  }

  return { sent: true, message: "OTP sent successfully." };
}

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse<SuccessResponse | ErrorResponse>
) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed." });
  }

  const { action, channel, target, otp } = (req.body || {}) as {
    action?: "send_otp" | "verify_otp";
    channel?: "phone" | "email";
    target?: string;
    otp?: string;
  };

  if (!action || !channel || !target || typeof target !== "string") {
    return res.status(400).json({ error: "Missing action, channel or target." });
  }

  if (channel !== "phone" && channel !== "email") {
    return res.status(400).json({ error: "Unsupported channel." });
  }

  const cleanTarget = target.trim();
  if (channel === "phone" && !/^\+[1-9]\d{6,14}$/.test(cleanTarget)) {
    return res.status(400).json({ error: "Enter a valid E.164 phone number (e.g. +919876543210)." });
  }

  const key = otpKey(channel, cleanTarget);
  const limit = checkInMemoryRateLimit(`auth-otp:${key}:${action}`, 6, 5 * 60 * 1000);
  if (!limit.allowed) {
    res.setHeader("Retry-After", String(limit.retryAfterSeconds));
    return res.status(429).json({ error: "Too many OTP attempts. Please try again later." });
  }

  if (action === "send_otp") {
    const code = String(crypto.randomInt(100000, 1000000));
    const salt = crypto.randomBytes(16).toString("hex");
    otpStore.set(key, {
      hash: hashOtp(code, salt),
      salt,
      expiresAt: Date.now() + OTP_TTL_MS,
      attempts: 0,
    });

    if (channel === "phone") {
      try {
        const smsResult = await sendSmsOtp(cleanTarget, code);
        if (!smsResult.sent) {
          otpStore.delete(key);
          return res.status(503).json({ error: smsResult.message });
        }
      } catch {
        otpStore.delete(key);
        return res.status(500).json({ error: "Unexpected SMS provider error." });
      }
      return res.status(200).json({ status: "ok", message: "OTP sent." });
    }

    otpStore.delete(key);
    return res.status(400).json({
      error: "Use /api/send-otp for email verification codes.",
    });
  }

  if (action === "verify_otp") {
    if (!otp || !/^\d{6}$/.test(String(otp).trim())) {
      return res.status(400).json({ error: "Valid 6-digit OTP is required." });
    }

    const record = otpStore.get(key);
    if (!record) {
      return res.status(400).json({ error: "No OTP request found. Please request OTP first." });
    }

    if (Date.now() > record.expiresAt) {
      otpStore.delete(key);
      return res.status(400).json({ error: "OTP expired. Please request a new OTP." });
    }

    if (record.attempts >= MAX_ATTEMPTS) {
      otpStore.delete(key);
      return res.status(429).json({ error: "Too many invalid attempts. Request a new OTP." });
    }

    const candidate = hashOtp(String(otp).trim(), record.salt);
    if (!timingSafeHexEqual(candidate, record.hash)) {
      record.attempts += 1;
      return res.status(400).json({ error: "Invalid OTP." });
    }

    otpStore.delete(key);
    return res.status(200).json({ status: "ok", message: "OTP verified." });
  }

  return res.status(400).json({ error: "Unsupported action." });
}