"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import {
  Home,
  LayoutDashboard,
  Timer,
  CalendarCheck,
  Users,
  FileStack,
  Bot,
  Activity,
  Settings,
  Trash2,
  GraduationCap,
  ShieldOff,
  Palette,
  MoreHorizontal,
  X,
  Search,
} from "lucide-react";

const navItems = [
  { name: "Home", href: "/home", icon: Home, group: "Core" },
  { name: "Dashboard", href: "/dashboard", icon: LayoutDashboard, group: "Core" },
  { name: "Study Sessions", href: "/sessions", icon: Timer, group: "Core" },
  { name: "Study Plans", href: "/study-plans", icon: CalendarCheck, group: "Core" },
  { name: "Friends", href: "/friends", icon: Users, group: "Core" },
  { name: "File Converter", href: "/converter", icon: FileStack, group: "Tools" },
  { name: "NoteX Bot", href: "/notex", icon: Bot, group: "Tools" },
  { name: "Classroom", href: "/classroom", icon: GraduationCap, group: "Tools" },
  { name: "Blocker", href: "/blocker", icon: ShieldOff, group: "Tools" },
  { name: "Activity", href: "/activity", icon: Activity, group: "Manage" },
  { name: "Settings", href: "/settings", icon: Settings, group: "Manage" },
  { name: "Theme", href: "/theme", icon: Palette, group: "Manage" },
  { name: "Trash", href: "/trash", icon: Trash2, group: "Manage" },
] as const;

const primaryMobile = ["/home", "/sessions", "/study-plans", "/notex"];

export default function Sidebar() {
  const router = useRouter();
  const [moreOpen, setMoreOpen] = useState(false);
  const isActive = (href: string) => router.pathname === href;
  const mobileMoreItems = navItems.filter(
    (item) => !primaryMobile.includes(item.href)
  );

  function openSearch() {
    window.dispatchEvent(new CustomEvent("tracex-open-command"));
  }

  return (
    <>
      <aside
        className="sticky top-0 hidden h-screen w-[248px] shrink-0 border-r px-4 py-6 lg:flex lg:flex-col"
        style={{ background: "var(--surface)", borderColor: "var(--border)" }}
      >
        <Link href="/home" className="mb-5 block px-3" aria-label="TraceX home">
          <div className="flex items-center gap-2">
            <span
              className="flex h-8 w-8 items-center justify-center rounded-[10px] text-sm font-black text-white"
              style={{ background: "var(--primary)" }}
            >
              T
            </span>
            <span className="text-[21px] font-semibold tracking-[-.06em]">
              Trace<span style={{ color: "var(--primary)" }}>X</span>
            </span>
          </div>
          <p
            className="mt-1.5 pl-10 text-[10px] font-medium uppercase tracking-[.16em]"
            style={{ color: "var(--muted)" }}
          >
            Study with intention
          </p>
        </Link>

        <button
          type="button"
          onClick={openSearch}
          className="mb-5 flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs transition-colors hover:bg-[var(--surface-hover)]"
          style={{
            background: "var(--background-soft)",
            borderColor: "var(--border)",
            color: "var(--muted)",
          }}
          aria-label="Open global search"
        >
          <span className="flex items-center gap-2">
            <Search size={14} /> Search…
          </span>
          <kbd
            className="rounded border px-1.5 py-0.5 font-mono text-[9px]"
            style={{ borderColor: "var(--border)" }}
          >
            Ctrl+K
          </kbd>
        </button>

        <nav className="flex-1 space-y-5 overflow-y-auto pr-0.5" aria-label="Main navigation">
          {(["Core", "Tools", "Manage"] as const).map((group) => (
            <div key={group}>
              <p className="tx-eyebrow mb-2 px-3">{group}</p>
              <div className="space-y-0.5">
                {navItems
                  .filter((item) => item.group === group)
                  .map(({ name, href, icon: Icon }) => {
                    const active = isActive(href);
                    return (
                      <Link
                        key={href}
                        href={href}
                        aria-current={active ? "page" : undefined}
                        className="group relative flex items-center gap-3 rounded-[10px] px-3 py-[9px] text-[13px] font-medium transition-colors hover:bg-[var(--surface-hover)]"
                        style={{
                          color: active ? "var(--text)" : "var(--muted)",
                          background: active
                            ? "color-mix(in srgb, var(--primary), transparent 90%)"
                            : "transparent",
                        }}
                      >
                        {active && (
                          <span
                            className="absolute bottom-2 left-0 top-2 w-[3px] rounded-full"
                            style={{ background: "var(--primary)" }}
                          />
                        )}
                        <Icon
                          size={16}
                          strokeWidth={active ? 2.2 : 1.8}
                          style={{ color: active ? "var(--primary)" : "currentColor" }}
                        />
                        <span className="truncate">{name}</span>
                      </Link>
                    );
                  })}
              </div>
            </div>
          ))}
        </nav>

        <div
          className="mt-4 rounded-xl border p-3"
          style={{ borderColor: "var(--border)", background: "var(--background-soft)" }}
        >
          <p className="text-[11px] font-semibold">Protected focus</p>
          <p className="mt-1 text-[10px] leading-relaxed" style={{ color: "var(--muted)" }}>
            Press Ctrl+K anytime to jump between rooms, plans, and tools.
          </p>
        </div>
      </aside>

      <header
        className="fixed inset-x-0 top-0 z-40 flex h-14 items-center justify-between border-b px-4 lg:hidden"
        style={{ background: "var(--surface)", borderColor: "var(--border)" }}
      >
        <Link href="/home" className="flex items-center gap-2 text-lg font-semibold tracking-tight">
          <span
            className="flex h-7 w-7 items-center justify-center rounded-lg text-xs font-black text-white"
            style={{ background: "var(--primary)" }}
          >
            T
          </span>
          Trace<span style={{ color: "var(--primary)" }}>X</span>
        </Link>
        <button
          type="button"
          onClick={openSearch}
          aria-label="Open global search"
          className="flex h-9 w-9 items-center justify-center rounded-lg border"
          style={{ borderColor: "var(--border)", color: "var(--muted)" }}
        >
          <Search size={16} />
        </button>
      </header>

      <nav
        className="fixed inset-x-0 bottom-0 z-50 flex h-[68px] items-center justify-around border-t px-2 pb-[env(safe-area-inset-bottom)] lg:hidden"
        style={{ background: "var(--surface)", borderColor: "var(--border)" }}
        aria-label="Mobile navigation"
      >
        {primaryMobile.map((href) => {
          const item = navItems.find((entry) => entry.href === href)!;
          const Icon = item.icon;
          const active = isActive(href);
          const shortName =
            item.name === "Study Plans"
              ? "Plans"
              : item.name === "Study Sessions"
                ? "Focus"
                : item.name === "NoteX Bot"
                  ? "NoteX"
                  : item.name;
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className="flex min-w-[60px] flex-col items-center gap-1 rounded-lg px-2 py-1.5 text-[10px] font-medium"
              style={{ color: active ? "var(--primary)" : "var(--muted)" }}
            >
              <Icon size={19} strokeWidth={active ? 2.3 : 1.8} />
              {shortName}
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => setMoreOpen((value) => !value)}
          aria-expanded={moreOpen}
          aria-label="More navigation"
          className="flex min-w-[60px] flex-col items-center gap-1 rounded-lg px-2 py-1.5 text-[10px] font-medium"
          style={{
            color:
              moreOpen || mobileMoreItems.some((item) => isActive(item.href))
                ? "var(--primary)"
                : "var(--muted)",
          }}
        >
          {moreOpen ? <X size={19} /> : <MoreHorizontal size={19} />}
          More
        </button>
      </nav>

      {moreOpen && (
        <div
          className="fixed inset-x-3 bottom-[76px] z-[60] rounded-2xl border p-3 shadow-xl lg:hidden"
          style={{
            background: "var(--surface)",
            borderColor: "var(--border)",
            boxShadow: "var(--shadow)",
          }}
        >
          <div className="grid grid-cols-3 gap-2">
            {mobileMoreItems.map(({ name, href, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                onClick={() => setMoreOpen(false)}
                className="flex flex-col items-center gap-1.5 rounded-xl px-2 py-3 text-center text-[11px]"
                style={{
                  color: isActive(href) ? "var(--primary)" : "var(--text)",
                  background: isActive(href)
                    ? "color-mix(in srgb, var(--primary), transparent 90%)"
                    : "var(--background-soft)",
                }}
              >
                <Icon size={17} />
                <span className="truncate">{name}</span>
              </Link>
            ))}
          </div>
        </div>
      )}
      <div className="h-14 shrink-0 lg:hidden" aria-hidden="true" />
    </>
  );
}
