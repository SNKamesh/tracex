import type { NextApiRequest, NextApiResponse } from "next";
import { getAdminDb, verifyRequestUser } from "@/lib/firebaseAdmin";
import { timestampMillis } from "@/lib/tracex";

const ALLOWED_MODES = new Set(["solo", "group", "beast", "microstrict"]);

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET" && req.method !== "POST" && req.method !== "DELETE") {
    res.setHeader("Allow", "GET, POST, DELETE");
    return res.status(405).json({ error: "Method not allowed." });
  }

  try {
    const authUser = await verifyRequestUser(req);
    if (!authUser) {
      return res.status(401).json({ error: "A valid TraceX sign-in token is required." });
    }

    const db = getAdminDb();
    const sessions = db.collection("sessions");

    if (req.method === "GET") {
      const requestedLimit = Number(req.query.limit);
      const limit =
        Number.isInteger(requestedLimit) && requestedLimit >= 1 && requestedLimit <= 200
          ? requestedLimit
          : 100;

      // Single-field query avoids requiring a composite index in Firebase Console.
      const snapshot = await sessions.where("userId", "==", authUser.uid).get();

      const latestSessions = snapshot.docs
        .sort(
          (a, b) =>
            timestampMillis(b.get("createdAt") || b.get("endedAt")) -
            timestampMillis(a.get("createdAt") || a.get("endedAt"))
        )
        .slice(0, limit)
        .map((document) => ({ id: document.id, ...document.data() }));

      return res.status(200).json({ sessions: latestSessions });
    }

    if (req.method === "DELETE") {
      const sessionId = typeof req.query.id === "string" ? req.query.id.trim() : "";
      if (!sessionId || sessionId.length > 128 || sessionId.includes("/")) {
        return res.status(400).json({ error: "Invalid session ID." });
      }
      const ref = sessions.doc(sessionId);
      const snap = await ref.get();
      if (!snap.exists) return res.status(404).json({ error: "Session not found." });
      if (snap.data()?.userId !== authUser.uid) {
        return res.status(403).json({ error: "Not authorized to delete this session." });
      }
      await ref.delete();
      return res.status(200).json({ success: true });
    }

    const body = (req.body || {}) as {
      durationSeconds?: unknown;
      distractions?: unknown;
      focusScore?: unknown;
      beastModeBlocked?: unknown;
      mode?: unknown;
      worldId?: unknown;
      worldName?: unknown;
      endedAt?: unknown;
    };

    const durationSeconds = Number(body.durationSeconds);
    const distractions = body.distractions === undefined ? 0 : Number(body.distractions);
    const beastModeBlocked =
      body.beastModeBlocked === undefined ? 0 : Number(body.beastModeBlocked);
    const focusScore =
      body.focusScore === undefined || body.focusScore === null
        ? null
        : Number(body.focusScore);

    if (!Number.isSafeInteger(durationSeconds) || durationSeconds < 1 || durationSeconds > 86400) {
      return res.status(400).json({
        error: "Session duration must be between 1 second and 24 hours.",
      });
    }
    if (!Number.isSafeInteger(distractions) || distractions < 0 || distractions > 10000) {
      return res.status(400).json({
        error: "Interruption count must be a non-negative whole number.",
      });
    }
    if (
      !Number.isSafeInteger(beastModeBlocked) ||
      beastModeBlocked < 0 ||
      beastModeBlocked > 10000
    ) {
      return res.status(400).json({
        error: "Blocked attempt count must be a non-negative whole number.",
      });
    }
    if (
      focusScore !== null &&
      (!Number.isFinite(focusScore) || focusScore < 0 || focusScore > 100)
    ) {
      return res.status(400).json({ error: "Focus score must be between 0 and 100." });
    }

    const endedAt = body.endedAt === undefined ? Date.now() : Number(body.endedAt);
    if (!Number.isFinite(endedAt) || endedAt <= 0 || endedAt > Date.now() + 60_000) {
      return res.status(400).json({ error: "Invalid session end time." });
    }

    const mode =
      typeof body.mode === "string" && ALLOWED_MODES.has(body.mode.toLowerCase())
        ? body.mode.toLowerCase()
        : "solo";

    const worldId = typeof body.worldId === "string" ? body.worldId.slice(0, 80) : null;
    const worldName = typeof body.worldName === "string" ? body.worldName.slice(0, 100) : null;

    const saved = await sessions.add({
      userId: authUser.uid,
      durationSeconds,
      distractions,
      focusScore,
      beastModeBlocked,
      mode,
      worldId,
      worldName,
      endedAt,
      createdAt: new Date(),
    });

    return res.status(201).json({ success: true, id: saved.id });
  } catch (error) {
    const status = (error as { status?: number })?.status === 503 ? 503 : 500;
    console.error("Session API error", error instanceof Error ? error.message : error);
    return res.status(status).json({
      error: status === 503
        ? "Session database is not configured on this server."
        : "Could not access session history. Please try again.",
    });
  }
}
