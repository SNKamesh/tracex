import type { NextApiRequest, NextApiResponse } from "next";
import { getAdminDb, verifyRequestUser } from "@/lib/firebaseAdmin";
import { normalizeDomain } from "@/lib/security";

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  if (req.method !== "GET" && req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ error: "Method not allowed." });
  }

  try {
    const authUser = await verifyRequestUser(req);
    if (!authUser) {
      return res.status(401).json({ error: "Authentication required." });
    }

    const db = getAdminDb();
    const ref = db.collection("users").doc(authUser.uid).collection("settings").doc("blocker");

    if (req.method === "GET") {
      const snap = await ref.get();
      const data = snap.exists ? snap.data() || {} : {};
      return res.status(200).json({
        blockedSites: Array.isArray(data.blockedSites) ? data.blockedSites : [],
        beastMode: Boolean(data.beastMode),
        beastUntil: typeof data.beastUntil === "number" ? data.beastUntil : 0,
        timerUntil: typeof data.timerUntil === "number" ? data.timerUntil : 0,
        incognitoDetection: Boolean(data.incognitoDetection),
        tabSwitchDetection: data.tabSwitchDetection !== false,
        attemptsBlocked: Number(data.attemptsBlocked) || 0,
      });
    }

    const body = (req.body || {}) as {
      blockedSites?: unknown;
      beastMode?: unknown;
      beastUntil?: unknown;
      timerUntil?: unknown;
      incognitoDetection?: unknown;
      tabSwitchDetection?: unknown;
    };

    const userSnap = await db.collection("users").doc(authUser.uid).get();
    const tier = String(userSnap.data()?.subscriptionTier || "freemium").toLowerCase();
    const beastAllowed = tier === "pro" || tier === "supreme";

    const cleanedSites = Array.isArray(body.blockedSites)
      ? Array.from(
          new Set(
            body.blockedSites
              .filter((s): s is string => typeof s === "string")
              .map(normalizeDomain)
              .filter(Boolean)
          )
        ).slice(0, 200)
      : undefined;

    const payload: Record<string, unknown> = { updatedAt: Date.now() };
    if (cleanedSites !== undefined) payload.blockedSites = cleanedSites;
    if (typeof body.incognitoDetection === "boolean") {
      payload.incognitoDetection = body.incognitoDetection;
    }
    if (typeof body.tabSwitchDetection === "boolean") {
      payload.tabSwitchDetection = body.tabSwitchDetection;
    }
    if (typeof body.timerUntil === "number" && Number.isFinite(body.timerUntil)) {
      payload.timerUntil = body.timerUntil > Date.now() ? body.timerUntil : 0;
    }
    if (typeof body.beastMode === "boolean") {
      if (body.beastMode && !beastAllowed) {
        return res.status(403).json({
          error: "Beast Mode requires an active Pro or Supreme subscription.",
        });
      }
      payload.beastMode = body.beastMode;
      payload.beastUntil =
        body.beastMode && typeof body.beastUntil === "number" ? body.beastUntil : 0;
    }

    await ref.set(payload, { merge: true });
    return res.status(200).json({ status: "ok", ...payload });
  } catch (error) {
    const status = (error as { status?: number })?.status === 503 ? 503 : 500;
    return res.status(status).json({
      error: status === 503
        ? "Database service is not configured on this server."
        : "Could not update blocker settings.",
    });
  }
}
