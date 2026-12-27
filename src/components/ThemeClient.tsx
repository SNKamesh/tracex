"use client";

import { useState } from "react";
import { useRouter } from "next/router";
import { doc, updateDoc } from "firebase/firestore";
import Button from "./Button";
import ThemePreview from "./ThemePreview";
import { auth, db } from "@/lib/firebase";
import { Theme, THEME_STORAGE_KEY, useTheme } from "@/context/ThemeProvider";

const themes: Array<{ name: string; key: Theme; description: string; bg: string }> = [
  { name: "AMOLED", key: "amoled", description: "True #000000 black with warm, low-glare surfaces.", bg: "#000000" },
  { name: "Dark", key: "dark", description: "Warm charcoal for comfortable everyday study.", bg: "#171916" },
  { name: "Light", key: "light", description: "Soft paper tones with clear, readable contrast.", bg: "#F4F2EC" },
];

export default function ThemeClient() {
  const router = useRouter();
  const { theme: selected, setTheme } = useTheme();
  const [loading, setLoading] = useState(false);

  const currentTheme = themes.find((t) => t.key === selected) || themes[0];
  const isLight = selected === "light";
  const textColor = isLight ? "#242820" : "#F2F1EB";
  const subColor = isLight ? "#5E655A" : "#9AA295";

  async function applyThemeAndContinue() {
    setLoading(true);
    try {
      const user = auth.currentUser;
      if (user) {
        await updateDoc(doc(db, "users", user.uid), { theme: selected });
      }
      localStorage.setItem(THEME_STORAGE_KEY, selected);
      await router.push("/home");
    } catch (error) {
      console.error("Error saving theme to cloud:", error);
      await router.push("/home");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      style={{
        minHeight: "100vh",
        backgroundColor: currentTheme.bg,
        color: textColor,
        transition: "background-color 0.25s, color 0.25s",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "36px 16px",
      }}
    >
      <div style={{ width: "100%", maxWidth: "900px" }}>
        <p style={{ textAlign: "center", fontSize: "11px", fontWeight: 700, letterSpacing: ".16em", textTransform: "uppercase", color: subColor, marginBottom: "10px" }}>
          Appearance
        </p>
        <h1 style={{ textAlign: "center", fontSize: "32px", fontWeight: 650, letterSpacing: "-.04em", marginBottom: "8px" }}>
          Make TraceX feel like yours.
        </h1>
        <p style={{ textAlign: "center", color: subColor, marginBottom: "32px", fontSize: "13px" }}>
          Choose a comfortable palette for your study workspace.
        </p>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: "16px" }}>
          {themes.map((themeOption) => (
            <button
              key={themeOption.key}
              type="button"
              onClick={() => setTheme(themeOption.key)}
              style={{ textAlign: "left", background: "none", border: "none", cursor: "pointer", padding: 0 }}
            >
              <ThemePreview theme={themeOption} selected={selected === themeOption.key} isLight={isLight} />
            </button>
          ))}
        </div>

        <div style={{ display: "flex", justifyContent: "center", marginTop: "32px" }}>
          <Button onClick={() => void applyThemeAndContinue()} disabled={loading}>
            {loading ? "Saving Theme..." : "Continue to Home"}
          </Button>
        </div>
      </div>
    </div>
  );
}