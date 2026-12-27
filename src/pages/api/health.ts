import type { NextApiRequest, NextApiResponse } from "next";
import { isAdminConfigured } from "@/lib/firebaseAdmin";

export default function handler(_req: NextApiRequest, res: NextApiResponse) {
  res.status(200).json({
    status: "healthy",
    service: "tracex-web",
    firebaseAdminConfigured: isAdminConfigured(),
    timestamp: new Date().toISOString(),
  });
}
