import type { NextApiRequest, NextApiResponse } from "next";
import { getState, updateState } from "@/lib/syncStore";
import { verifyRequestUser } from "@/lib/firebaseAdmin";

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

    if (req.method === "GET") {
      return res.status(200).json(getState(authUser.uid));
    }

    const body = (req.body || {}) as { studyPlan?: unknown; theme?: unknown };
    const update: { studyPlan?: { id: string; title: string; duration: string }[]; theme?: string } = {};

    if (Array.isArray(body.studyPlan)) {
      update.studyPlan = body.studyPlan
        .slice(0, 100)
        .filter((item): item is { id: string; title: string; duration: string } =>
          Boolean(
            item &&
              typeof item === "object" &&
              typeof (item as { id?: unknown }).id === "string" &&
              typeof (item as { title?: unknown }).title === "string"
          )
        )
        .map((item) => ({
          id: item.id.slice(0, 64),
          title: item.title.slice(0, 200),
          duration: typeof item.duration === "string" ? item.duration.slice(0, 40) : "",
        }));
    }

    if (typeof body.theme === "string" && ["amoled", "dark", "light"].includes(body.theme)) {
      update.theme = body.theme;
    }

    return res.status(200).json(updateState(authUser.uid, update));
  } catch (error) {
    const status = (error as { status?: number })?.status === 503 ? 503 : 500;
    return res.status(status).json({
      error: status === 503 ? "Auth service not configured." : "Sync request failed.",
    });
  }
}
