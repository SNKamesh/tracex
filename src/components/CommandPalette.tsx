"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/router";
import { ArrowRight, Moon, Search, Sun, Contrast } from "lucide-react";
import { navItems } from "@/lib/navigation";
import { useTheme } from "@/context/ThemeProvider";

export default function CommandPalette() {
  const router = useRouter();
  const { setTheme } = useTheme();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((prev) => !prev);
      } else if (event.key === "Escape") {
        setOpen(false);
      }
    };
    const onOpenEvent = () => setOpen(true);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("tracex-open-command", onOpenEvent);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("tracex-open-command", onOpenEvent);
    };
  }, []);

  const items = useMemo(() => {
    const base = navItems.map((item) => ({
      id: `nav-${item.href}`,
      label: item.label,
      meta: item.group,
      keywords: (item.keywords || []).join(" "),
      run: () => void router.push(item.href),
    }));
    const themeActions = [
      {
        id: "theme-amoled",
        label: "Switch theme to AMOLED Black",
        meta: "Theme",
        keywords: "amoled black theme true black",
        icon: Contrast,
        run: () => setTheme("amoled"),
      },
      {
        id: "theme-dark",
        label: "Switch theme to Dark",
        meta: "Theme",
        keywords: "dark charcoal theme",
        icon: Moon,
        run: () => setTheme("dark"),
      },
      {
        id: "theme-light",
        label: "Switch theme to Light",
        meta: "Theme",
        keywords: "light warm paper theme",
        icon: Sun,
        run: () => setTheme("light"),
      },
    ];
    const all = [...base, ...themeActions];
    const needle = query.trim().toLowerCase();
    if (!needle) return all;
    return all.filter((item) =>
      `${item.label} ${item.meta} ${item.keywords}`.toLowerCase().includes(needle)
    );
  }, [query, router, setTheme]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[140] flex items-start justify-center bg-black/70 px-4 pt-[12vh] backdrop-blur-sm"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) setOpen(false);
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Global search and command palette"
        className="w-full max-w-lg overflow-hidden rounded-2xl border shadow-2xl"
        style={{ background: "var(--surface-solid)", borderColor: "var(--border)" }}
      >
        <div className="flex items-center gap-3 border-b px-4 py-3.5" style={{ borderColor: "var(--border)" }}>
          <Search size={16} style={{ color: "var(--muted)" }} />
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Jump to a page or switch theme..."
            className="min-w-0 flex-1 border-none bg-transparent p-0 text-sm outline-none focus-visible:shadow-none"
            style={{ color: "var(--text)", border: "none", background: "transparent" }}
          />
          <kbd
            className="rounded border px-1.5 py-0.5 font-mono text-[10px]"
            style={{ borderColor: "var(--border)", color: "var(--muted)" }}
          >
            ESC
          </kbd>
        </div>
        <div className="max-h-[55vh] overflow-y-auto p-2">
          {items.length === 0 ? (
            <p className="px-3 py-8 text-center text-xs" style={{ color: "var(--muted)" }}>
              No matching pages or commands.
            </p>
          ) : (
            items.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  item.run();
                  setOpen(false);
                  setQuery("");
                }}
                className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left text-xs transition-colors hover:bg-[var(--surface-hover)]"
              >
                <span className="font-medium" style={{ color: "var(--text)" }}>
                  {item.label}
                </span>
                <span className="flex items-center gap-2 text-[10px]" style={{ color: "var(--muted)" }}>
                  {item.meta}
                  <ArrowRight size={12} />
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
