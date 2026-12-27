import "@/styles/globals.css";

import type { AppProps } from "next/app";
import { useRouter } from "next/router";
import { useEffect, useState } from "react";

import { AuthProvider } from "@/lib/AuthContext";
import { ThemeProvider } from "@/context/ThemeProvider";
import ProtectedRoute from "@/components/auth/ProtectedRoute";
import ErrorBoundary from "@/components/ErrorBoundary";
import { ToastProvider } from "@/components/ToastProvider";
import CommandPalette from "@/components/CommandPalette";

const PUBLIC_ROUTES = ["/", "/login", "/signup", "/register"];

export default function App({ Component, pageProps }: AppProps) {
  const router = useRouter();
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const syncOnline = () => setOffline(!navigator.onLine);
    syncOnline();
    window.addEventListener("online", syncOnline);
    window.addEventListener("offline", syncOnline);
    return () => {
      window.removeEventListener("online", syncOnline);
      window.removeEventListener("offline", syncOnline);
    };
  }, []);

  useEffect(() => {
    const titles: Record<string, string> = {
      "/home": "Home",
      "/dashboard": "Dashboard",
      "/sessions": "Study Sessions",
      "/study-plans": "Study Plans",
      "/friends": "Friends",
      "/converter": "File Converter",
      "/notex": "NoteX Bot",
      "/classroom": "Classroom",
      "/blocker": "Blocker",
      "/activity": "Activity",
      "/settings": "Settings",
      "/theme": "Theme",
      "/trash": "Trash",
    };

    const recordVisit = (url: string) => {
      const path = url.split(/[?#]/)[0] || "/";
      const title = titles[path];
      if (!title || path === "/home") return;
      try {
        const stored = JSON.parse(window.localStorage.getItem("tracex:recently-opened") || "[]");
        const pages = Array.isArray(stored) ? stored : [];
        const next = [
          { path, title, visitedAt: Date.now() },
          ...pages.filter((item: { path?: string }) => item?.path !== path),
        ].slice(0, 6);
        window.localStorage.setItem("tracex:recently-opened", JSON.stringify(next));
      } catch {
        window.localStorage.removeItem("tracex:recently-opened");
      }
    };

    recordVisit(router.asPath);
    router.events.on("routeChangeComplete", recordVisit);
    return () => router.events.off("routeChangeComplete", recordVisit);
  }, [router]);

  const isPublicRoute = PUBLIC_ROUTES.includes(router.pathname);

  return (
    <ErrorBoundary>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            {offline && (
              <div
                role="status"
                className="fixed inset-x-0 top-0 z-[150] border-b px-4 py-1.5 text-center text-[11px] font-medium"
                style={{
                  background: "var(--surface-solid)",
                  borderColor: "var(--warning)",
                  color: "var(--warning)",
                }}
              >
                You appear to be offline. Changes will sync when your connection returns.
              </div>
            )}
            {isPublicRoute ? (
              <Component {...pageProps} />
            ) : (
              <ProtectedRoute>
                <Component {...pageProps} />
                <CommandPalette />
              </ProtectedRoute>
            )}
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}