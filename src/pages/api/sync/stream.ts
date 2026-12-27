import type { NextApiRequest, NextApiResponse } from "next";
import { addClient, getState, removeClient } from "@/lib/syncStore";
import { verifyRequestUser } from "@/lib/firebaseAdmin";

export const config = {
  api: {
    bodyParser: false,
  },
};

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    const authUser = await verifyRequestUser(req);
    if (!authUser) {
      return res.status(401).json({ error: "Authentication required." });
    }

    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    });

    res.write(`data: ${JSON.stringify(getState(authUser.uid))}\n\n`);
    addClient(authUser.uid, res);

    req.on("close", () => {
      removeClient(authUser.uid, res);
    });
  } catch (error) {
    const status = (error as { status?: number })?.status === 503 ? 503 : 500;
    return res.status(status).json({ error: "Sync stream unavailable." });
  }
}
