import crypto from "node:crypto";
import type { NextApiRequest, NextApiResponse } from "next";
import { getAdminDb, verifyRequestUser } from "@/lib/firebaseAdmin";
import { containsAbusiveContent, SAFETY_DISCLAIMER_TEXT, USER_TYPES } from "@/lib/tracex";

function generateTraceXId(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 6; i += 1) {
    suffix += chars[crypto.randomInt(chars.length)];
  }
  return `TRX-${suffix}`;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed." });
  }

  try {
    const authUser = await verifyRequestUser(req);
    if (!authUser) {
      return res.status(401).json({ error: "Authentication required." });
    }

    const { name, studyType, safetyAccepted } = (req.body || {}) as {
      name?: string;
      studyType?: string;
      safetyAccepted?: boolean;
    };

    const cleanName = typeof name === "string" ? name.trim().slice(0, 60) : "";
    if (cleanName && containsAbusiveContent(cleanName)) {
      return res.status(400).json({ error: SAFETY_DISCLAIMER_TEXT });
    }

    const validType = USER_TYPES.includes(studyType as (typeof USER_TYPES)[number])
      ? studyType
      : "Other";

    const db = getAdminDb();
    const ref = db.collection("users").doc(authUser.uid);
    const snap = await ref.get();

    if (snap.exists) {
      const existing = snap.data() || {};
      const updates: Record<string, unknown> = {};
      if (!existing.tracexId && !existing.traceId) {
        let candidate = generateTraceXId();
        for (let attempt = 0; attempt < 10; attempt += 1) {
          const check = await db.collection("users").where("tracexId", "==", candidate).limit(1).get();
          if (check.empty) break;
          candidate = generateTraceXId();
        }
        updates.tracexId = candidate;
      } else if (!existing.tracexId && existing.traceId) {
        updates.tracexId = existing.traceId;
      }
      if (safetyAccepted === true && !existing.safetyAccepted) {
        updates.safetyAccepted = true;
        updates.safetyAcceptedAt = Date.now();
      }
      if (Object.keys(updates).length > 0) {
        await ref.set(updates, { merge: true });
      }
      return res.status(200).json({ ...existing, ...updates });
    }

    let tracexId = "";
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const candidate = generateTraceXId();
      const [byNew, byLegacy] = await Promise.all([
        db.collection("users").where("tracexId", "==", candidate).limit(1).get(),
        db.collection("users").where("traceId", "==", candidate).limit(1).get(),
      ]);
      if (byNew.empty && byLegacy.empty) {
        tracexId = candidate;
        break;
      }
    }

    if (!tracexId) {
      return res.status(503).json({ error: "Could not allocate a unique TraceX ID. Please retry." });
    }

    const userData = {
      uid: authUser.uid,
      name: cleanName || "Scholar",
      studyType: validType,
      email: authUser.email || "",
      tracexId,
      subscriptionTier: "freemium",
      safetyAccepted: Boolean(safetyAccepted),
      safetyAcceptedAt: safetyAccepted ? Date.now() : null,
      friends: [],
      sentReqs: [],
      receivedReqs: [],
      blockedUsers: [],
      hideOnlineStatus: false,
      hideTraceXId: false,
      micEligible18Plus: false,
      status: "Online",
      createdAt: Date.now(),
    };

    await ref.set(userData);
    return res.status(201).json(userData);
  } catch (error) {
    const status = (error as { status?: number })?.status === 503 ? 503 : 500;
    console.error("User setup error:", error instanceof Error ? error.message : error);
    return res.status(status).json({
      error: status === 503
        ? "Database service is not configured on this server."
        : "Failed to initialize user profile.",
    });
  }
}