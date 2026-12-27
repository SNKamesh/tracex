export type UserType =
  | "School"
  | "University"
  | "Competitive"
  | "Self-learner"
  | "Coaching"
  | "Other";

export const USER_TYPES: UserType[] = [
  "School",
  "University",
  "Competitive",
  "Self-learner",
  "Coaching",
  "Other",
];

export type SubscriptionTier = "freemium" | "pro" | "supreme";

export type TierSpec = {
  id: SubscriptionTier;
  name: string;
  priceLabel: string;
  maxParticipants: number;
  adsEnabled: boolean;
  beastMode: boolean;
  microStrict: boolean;
  breakoutRooms: boolean;
  analyticsRange: string;
  wallpaperTier: string;
  audioTier: string;
  highlights: string[];
};

export const SUBSCRIPTION_TIERS: Record<SubscriptionTier, TierSpec> = {
  freemium: {
    id: "freemium",
    name: "Freemium",
    priceLabel: "Free",
    maxParticipants: 20,
    adsEnabled: true,
    beastMode: false,
    microStrict: false,
    breakoutRooms: false,
    analyticsRange: "7 days",
    wallpaperTier: "HD presets",
    audioTier: "Core ambient",
    highlights: [
      "Up to 20 participants per room",
      "HD focus wallpapers",
      "Core study plan sync & analytics",
      "Ad-supported experience",
    ],
  },
  pro: {
    id: "pro",
    name: "Pro",
    priceLabel: "Billing pending setup",
    maxParticipants: 100,
    adsEnabled: false,
    beastMode: true,
    microStrict: false,
    breakoutRooms: false,
    analyticsRange: "30 days",
    wallpaperTier: "Premium presets",
    audioTier: "Full ambient library",
    highlights: [
      "No advertisements",
      "Beast Mode focus lock",
      "40 to 100 room participants",
      "30-day analytics & premium wallpapers",
    ],
  },
  supreme: {
    id: "supreme",
    name: "Supreme",
    priceLabel: "Billing pending setup",
    maxParticipants: 200,
    adsEnabled: false,
    beastMode: true,
    microStrict: true,
    breakoutRooms: true,
    analyticsRange: "Full history",
    wallpaperTier: "4K presets",
    audioTier: "Ambient + Brainwave + 8D",
    highlights: [
      "No advertisements",
      "Beast Mode & MicroStrict tracking",
      "Up to 200 participants & breakout rooms",
      "Full analytics, 4K presets & brainwave audio",
    ],
  },
};

export type WallpaperPreset = {
  id: string;
  name: string;
  description: string;
  tier: SubscriptionTier;
  accent: string;
  bgFrom: string;
  bgTo: string;
};

export const APPROVED_WALLPAPERS: WallpaperPreset[] = [
  {
    id: "orbit",
    name: "Orbit Station",
    description: "Quiet, spacious ambience for long stretches of deep work.",
    tier: "freemium",
    accent: "#A8A6C9",
    bgFrom: "#101218",
    bgTo: "#181B22",
  },
  {
    id: "rain",
    name: "Neo Library",
    description: "A rainy reading-room atmosphere for calm, steady study.",
    tier: "freemium",
    accent: "#9CB8B4",
    bgFrom: "#101616",
    bgTo: "#192221",
  },
  {
    id: "exam",
    name: "Exam Arena",
    description: "A minimal, focused setting for timed practice and revision.",
    tier: "freemium",
    accent: "#D17A55",
    bgFrom: "#181310",
    bgTo: "#241B16",
  },
  {
    id: "zen",
    name: "Zen Garden",
    description: "A softer environment for reflection and lighter tasks.",
    tier: "freemium",
    accent: "#A5B38D",
    bgFrom: "#121611",
    bgTo: "#1B2219",
  },
  {
    id: "library-night",
    name: "Midnight Archive",
    description: "Warm desk-lamp tones built for late-night reading.",
    tier: "pro",
    accent: "#D7A35C",
    bgFrom: "#120F0A",
    bgTo: "#1E1911",
  },
  {
    id: "minimal-desk",
    name: "Minimal Desk",
    description: "Uncluttered warm charcoal for distraction-free writing.",
    tier: "pro",
    accent: "#C9CEC3",
    bgFrom: "#0E0F0E",
    bgTo: "#1B1D1A",
  },
  {
    id: "alpine-dawn",
    name: "Alpine Dawn (4K)",
    description: "Crisp morning mountain palette for early study blocks.",
    tier: "supreme",
    accent: "#86A9B8",
    bgFrom: "#0D1318",
    bgTo: "#1A242D",
  },
  {
    id: "obsidian-grid",
    name: "Obsidian Grid (4K)",
    description: "True-black AMOLED architectural grid with low eye strain.",
    tier: "supreme",
    accent: "#D17A55",
    bgFrom: "#000000",
    bgTo: "#0B0B0B",
  },
];

export const TIER_ORDER: Record<SubscriptionTier, number> = {
  freemium: 0,
  pro: 1,
  supreme: 2,
};

export function normalizeTier(value: unknown): SubscriptionTier {
  const lower = String(value || "freemium").toLowerCase();
  if (lower === "pro") return "pro";
  if (lower === "supreme") return "supreme";
  return "freemium";
}

export function canAccessTier(
  userTier: SubscriptionTier,
  requiredTier: SubscriptionTier
): boolean {
  return TIER_ORDER[userTier] >= TIER_ORDER[requiredTier];
}

export function generateCryptoToken(byteLength = 24): string {
  if (typeof window !== "undefined" && window.crypto?.getRandomValues) {
    const bytes = new Uint8Array(byteLength);
    window.crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

// 10-character TraceX ID format: TRX-XXXXXX
export function generateTraceXId(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  if (typeof window !== "undefined" && window.crypto?.getRandomValues) {
    const bytes = new Uint8Array(6);
    window.crypto.getRandomValues(bytes);
    for (let i = 0; i < 6; i += 1) {
      suffix += chars[bytes[i] % chars.length];
    }
  } else {
    for (let i = 0; i < 6; i += 1) {
      suffix += chars[Math.floor(Math.random() * chars.length)];
    }
  }
  return `TRX-${suffix}`;
}

export function getDisplayTraceXId(data: Record<string, unknown> | undefined | null): string {
  if (!data) return "";
  const id = data.tracexId ?? data.traceId ?? "";
  return typeof id === "string" ? id : "";
}

const BANNED_FRAGMENTS = [
  "fuck",
  "shit",
  "bitch",
  "nigga",
  "nigger",
  "porn",
  "whore",
  "slut",
  "asshole",
];

export function containsAbusiveContent(text: string): boolean {
  const normalized = text.toLowerCase().replace(/[^a-z]/g, "");
  return BANNED_FRAGMENTS.some((word) => normalized.includes(word));
}

export function isAdultEligible(birthDateIso?: string): boolean {
  if (!birthDateIso) return false;
  const parsed = Date.parse(birthDateIso);
  if (!Number.isFinite(parsed)) return false;
  const dob = new Date(parsed);
  const now = new Date();
  let age = now.getFullYear() - dob.getFullYear();
  const monthDiff = now.getMonth() - dob.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < dob.getDate())) {
    age -= 1;
  }
  return age >= 18 && age <= 120;
}

export function formatDurationCompact(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number(seconds) || 0));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m`;
  return safe > 0 ? `${safe}s` : "0m";
}

export function formatClockTimer(seconds: number): string {
  const safe = Math.max(0, Math.floor(Number(seconds) || 0));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  return [h, m, s].map((v) => String(v).padStart(2, "0")).join(":");
}

export function localDateKey(date: Date): string {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

export function timestampMillis(value: unknown): number {
  if (value instanceof Date) return value.getTime();
  if (typeof value === "number") return Number.isFinite(value) ? value : 0;
  if (typeof value === "string") {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  if (value && typeof value === "object") {
    const candidate = value as { toMillis?: () => number; _seconds?: number; seconds?: number };
    if (typeof candidate.toMillis === "function") {
      try {
        return candidate.toMillis();
      } catch {
        return 0;
      }
    }
    const seconds = candidate._seconds ?? candidate.seconds;
    if (typeof seconds === "number") return seconds * 1000;
  }
  return 0;
}

export function getApiBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000").replace(/\/+$/, "");
}

export type ActivityEntry = {
  id: string;
  action: string;
  category: "study" | "session" | "friends" | "settings" | "security" | "trash" | "notex";
  detail: string;
  createdAt: number;
};

export async function logUserActivity(
  uid: string,
  entry: Omit<ActivityEntry, "id" | "createdAt">
): Promise<void> {
  if (!uid) return;
  try {
    const { addDoc, collection } = await import("firebase/firestore");
    const { db } = await import("@/lib/firebase");
    await addDoc(collection(db, "users", uid, "activity"), {
      ...entry,
      createdAt: Date.now(),
    });
  } catch (error) {
    // Activity logging should never break primary user flows.
    console.warn("Could not record activity event:", error);
  }
}

export type TrashItem = {
  id: string;
  originalType: "studyPlan" | "note" | "session";
  originalId?: string;
  title: string;
  payload: Record<string, unknown>;
  deletedAt: number;
};

export async function moveItemToTrash(
  uid: string,
  item: Omit<TrashItem, "id" | "deletedAt">
): Promise<void> {
  const { addDoc, collection } = await import("firebase/firestore");
  const { db } = await import("@/lib/firebase");
  await addDoc(collection(db, "users", uid, "trash"), {
    ...item,
    deletedAt: Date.now(),
  });
}

export const SAFETY_DISCLAIMER_TEXT = "No abusive/vulgar content allowed.";
