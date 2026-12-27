import type { NextApiRequest } from "next";
import { initializeApp, getApps, cert, applicationDefault, App } from "firebase-admin/app";
import { getAuth, Auth } from "firebase-admin/auth";
import { getFirestore, Firestore } from "firebase-admin/firestore";

function parsePrivateKey(raw?: string): string {
  if (!raw) return "";
  let key = raw;
  if (key.startsWith('"') && key.endsWith('"')) {
    key = key.slice(1, -1);
  }
  return key.replace(/\\n/g, "\n");
}

function getAdminApp(): App {
  const existing = getApps();
  if (existing.length > 0) return existing[0];

  if (process.env.FIREBASE_SERVICE_ACCOUNT) {
    const parsed = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT) as {
      private_key?: string;
      [key: string]: unknown;
    };
    if (typeof parsed.private_key === "string") {
      parsed.private_key = parsePrivateKey(parsed.private_key);
    }
    return initializeApp({ credential: cert(parsed as Parameters<typeof cert>[0]) });
  }

  const projectId =
    process.env.FIREBASE_PROJECT_ID || process.env.FIREBASE_ADMIN_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = parsePrivateKey(process.env.FIREBASE_PRIVATE_KEY);

  if (projectId && clientEmail && privateKey) {
    return initializeApp({
      credential: cert({ projectId, clientEmail, privateKey }),
    });
  }

  if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    return initializeApp({ credential: applicationDefault() });
  }

  const error = new Error(
    "Firebase Admin credentials are not configured on this server."
  ) as Error & { status?: number };
  error.status = 503;
  throw error;
}

export function isAdminConfigured(): boolean {
  return Boolean(
    getApps().length > 0 ||
      process.env.FIREBASE_SERVICE_ACCOUNT ||
      process.env.GOOGLE_APPLICATION_CREDENTIALS ||
      ((process.env.FIREBASE_PROJECT_ID || process.env.FIREBASE_ADMIN_PROJECT_ID) &&
        process.env.FIREBASE_CLIENT_EMAIL &&
        process.env.FIREBASE_PRIVATE_KEY)
  );
}

export function getAdminDb(): Firestore {
  return getFirestore(getAdminApp());
}

export function getAdminAuth(): Auth {
  return getAuth(getAdminApp());
}

export async function verifyRequestUser(
  req: NextApiRequest
): Promise<{ uid: string; email: string; emailVerified: boolean } | null> {
  const authorization = req.headers.authorization;
  if (!authorization?.startsWith("Bearer ")) return null;
  const token = authorization.slice("Bearer ".length).trim();
  if (!token) return null;
  const decoded = await getAdminAuth().verifyIdToken(token);
  return {
    uid: decoded.uid,
    email: decoded.email || "",
    emailVerified: Boolean(decoded.email_verified),
  };
}