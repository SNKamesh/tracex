"use client";

import Link from "next/link";
import { Megaphone } from "lucide-react";

export default function AdsBanner({ visible = true }: { visible?: boolean }) {
  if (!visible) return null;

  return (
    <div
      role="region"
      aria-label="Freemium plan notice"
      className="my-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs"
      style={{
        background: "var(--surface)",
        borderColor: "var(--border)",
        color: "var(--muted)",
      }}
    >
      <span className="flex items-center gap-2">
        <Megaphone size={14} style={{ color: "var(--primary)" }} />
        <span>
          Freemium tier is ad-eligible. Ad slots remain inactive until an ad network is configured.
        </span>
      </span>
      <Link
        href="/settings#subscription"
        className="font-semibold hover:underline"
        style={{ color: "var(--primary)" }}
      >
        View Pro &amp; Supreme plans
      </Link>
    </div>
  );
}