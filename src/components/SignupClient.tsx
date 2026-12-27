"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/router";
import {
  ArrowLeft,
  Fingerprint,
  KeyRound,
  Mail,
  Phone,
  ShieldCheck,
} from "lucide-react";
import {
  ConfirmationResult,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  RecaptchaVerifier,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signOut,
} from "firebase/auth";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  where,
} from "firebase/firestore";
import { auth, db } from "@/lib/firebase";
import { api } from "@/lib/api";
import {
  containsAbusiveContent,
  generateCryptoToken,
  generateTraceXId,
  SAFETY_DISCLAIMER_TEXT,
  USER_TYPES,
  UserType,
} from "@/lib/tracex";
import Input from "./Input";
import Button from "./Button";
import Select from "./Select";
import { useToast } from "./ToastProvider";

const SESSION_KEY = "tracex_session_token";

type Step =
  | "start"
  | "signin"
  | "forgot"
  | "create_form"
  | "create_otp"
  | "phone"
  | "profile"
  | "safety";

function friendlyAuthError(error: unknown): string {
  const code = (error as { code?: string })?.code || "";
  switch (code) {
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Invalid email or password.";
    case "auth/email-already-in-use":
      return "An account with this email already exists. Please sign in.";
    case "auth/weak-password":
      return "Password must be at least 6 characters long.";
    case "auth/too-many-requests":
      return "Too many attempts. Please wait a few minutes and try again.";
    case "auth/invalid-email":
      return "Enter a valid email address.";
    case "auth/invalid-phone-number":
      return "Enter a valid phone number with country code (e.g. +919876543210).";
    case "auth/operation-not-allowed":
      return "This sign-in provider is not enabled in Firebase Authentication yet.";
    default:
      return error instanceof Error ? error.message : "Authentication failed. Please try again.";
  }
}

export default function SignupClient() {
  const router = useRouter();
  const { toast } = useToast();
  const [step, setStep] = useState<Step>("start");

  // Sign in
  const [siEmail, setSiEmail] = useState("");
  const [siPass, setSiPass] = useState("");
  const [siError, setSiError] = useState("");
  const [siLoading, setSiLoading] = useState(false);

  // Forgot password (via Firebase Auth signed reset link)
  const [fpEmail, setFpEmail] = useState("");
  const [fpError, setFpError] = useState("");
  const [fpDone, setFpDone] = useState(false);
  const [fpLoading, setFpLoading] = useState(false);

  // Email sign-up
  const [caEmail, setCaEmail] = useState("");
  const [caPass, setCaPass] = useState("");
  const [caPass2, setCaPass2] = useState("");
  const [caError, setCaError] = useState("");
  const [caLoading, setCaLoading] = useState(false);
  const [otpFallbackNotice, setOtpFallbackNotice] = useState("");

  // Server-verified email OTP
  const [enteredOtp, setEnteredOtp] = useState("");
  const [otpError, setOtpError] = useState("");
  const [otpLoading, setOtpLoading] = useState(false);
  const [otpTimer, setOtpTimer] = useState(60);
  const [canResend, setCanResend] = useState(false);

  // Phone sign-in (Firebase Phone Auth)
  const [phoneNumber, setPhoneNumber] = useState("+91");
  const [phoneOtp, setPhoneOtp] = useState("");
  const [phoneConfirmation, setPhoneConfirmation] = useState<ConfirmationResult | null>(null);
  const [phoneError, setPhoneError] = useState("");
  const [phoneLoading, setPhoneLoading] = useState(false);
  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);

  // Profile & safety
  const [name, setName] = useState("");
  const [studyType, setStudyType] = useState<UserType>(USER_TYPES[0]);
  const [profileError, setProfileError] = useState("");
  const [profileSaving, setProfileSaving] = useState(false);
  const [safetyChecked, setSafetyChecked] = useState(false);
  const [safetyError, setSafetyError] = useState("");
  const [safetySaving, setSafetySaving] = useState(false);
  const [assignedTraceXId, setAssignedTraceXId] = useState("");

  const [providerNotice, setProviderNotice] = useState("");

  const sessionUnsubRef = useRef<(() => void) | null>(null);
  const forcedOutRef = useRef(false);

  useEffect(() => {
    if (step !== "create_otp") return;
    setOtpTimer(60);
    setCanResend(false);
    const interval = window.setInterval(() => {
      setOtpTimer((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          setCanResend(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [step]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      if (user) {
        const storedToken = sessionStorage.getItem(SESSION_KEY);
        if (storedToken) startSessionWatcher(user.uid, storedToken);
      }
    });
    return () => {
      unsub();
      sessionUnsubRef.current?.();
      try {
        recaptchaRef.current?.clear();
      } catch {
        // Ignore cleanup errors.
      }
    };
  }, []);

  function startSessionWatcher(uid: string, myToken: string) {
    sessionUnsubRef.current?.();
    const ref = doc(db, "sessions", uid);
    sessionUnsubRef.current = onSnapshot(ref, async (snap) => {
      if (!snap.exists()) return;
      const activeToken = snap.data()?.token;
      if (activeToken && activeToken !== myToken && !forcedOutRef.current) {
        forcedOutRef.current = true;
        sessionUnsubRef.current?.();
        await signOut(auth);
        sessionStorage.removeItem(SESSION_KEY);
        toast("Your account was signed in on another device. Logged out for security.", "info");
        void router.replace("/signup");
      }
    });
  }

  async function writeSession(uid: string): Promise<string> {
    const token = generateCryptoToken(24);
    await setDoc(doc(db, "sessions", uid), {
      token,
      loginAt: Date.now(),
      userAgent: typeof navigator !== "undefined" ? navigator.userAgent.slice(0, 200) : "",
    });
    sessionStorage.setItem(SESSION_KEY, token);
    return token;
  }

  async function routeAfterSignIn(uid: string) {
    const snap = await getDoc(doc(db, "users", uid));
    if (!snap.exists() || !snap.data()?.name) {
      setStep("profile");
      return;
    }
    if (!snap.data()?.safetyAccepted) {
      setAssignedTraceXId(String(snap.data()?.tracexId || snap.data()?.traceId || ""));
      setStep("safety");
      return;
    }
    void router.push("/home");
  }

  async function handleSignIn(event: React.FormEvent) {
    event.preventDefault();
    setSiError("");
    if (!siEmail.trim().includes("@")) {
      setSiError("Enter a valid email address.");
      return;
    }
    if (!siPass) {
      setSiError("Enter your password.");
      return;
    }
    setSiLoading(true);
    try {
      const cred = await signInWithEmailAndPassword(auth, siEmail.trim(), siPass);
      const token = await writeSession(cred.user.uid);
      startSessionWatcher(cred.user.uid, token);
      await routeAfterSignIn(cred.user.uid);
    } catch (error) {
      setSiError(friendlyAuthError(error));
    } finally {
      setSiLoading(false);
    }
  }

  async function handleForgotPassword(event: React.FormEvent) {
    event.preventDefault();
    setFpError("");
    setFpDone(false);
    if (!fpEmail.trim().includes("@")) {
      setFpError("Enter a valid email address.");
      return;
    }
    setFpLoading(true);
    try {
      await sendPasswordResetEmail(auth, fpEmail.trim());
      setFpDone(true);
      toast("Password reset link sent if an account exists for that email.", "success");
    } catch (error) {
      setFpError(friendlyAuthError(error));
    } finally {
      setFpLoading(false);
    }
  }

  async function handleStartCreate(event: React.FormEvent) {
    event.preventDefault();
    setCaError("");
    setOtpFallbackNotice("");
    const email = caEmail.trim();
    if (!email.includes("@")) {
      setCaError("Enter a valid email address.");
      return;
    }
    if (caPass.length < 6) {
      setCaError("Password must be at least 6 characters.");
      return;
    }
    if (caPass !== caPass2) {
      setCaError("Passwords do not match.");
      return;
    }

    setCaLoading(true);
    try {
      const response = await fetch("/api/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "send", email }),
      });

      if (response.ok) {
        setStep("create_otp");
        toast("Verification code sent to your email.", "success");
        return;
      }

      const payload = (await response.json().catch(() => ({}))) as { error?: string };
      if (response.status === 503) {
        // Honest fallback when SMTP isn't configured: create account via Firebase Auth directly.
        const fallbackMsg =
          payload.error ||
          "Email OTP SMTP is not configured. Completing signup with Firebase Authentication.";
        setOtpFallbackNotice(fallbackMsg);
        toast(fallbackMsg, "info");
        const cred = await createUserWithEmailAndPassword(auth, email, caPass);
        const token = await writeSession(cred.user.uid);
        startSessionWatcher(cred.user.uid, token);
        setStep("profile");
        return;
      }
      setCaError(payload.error || "Could not send verification code.");
    } catch (error) {
      setCaError(friendlyAuthError(error));
    } finally {
      setCaLoading(false);
    }
  }

  async function handleResendOtp() {
    if (!canResend) return;
    setOtpError("");
    try {
      const response = await fetch("/api/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "send", email: caEmail.trim() }),
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as { error?: string };
        setOtpError(data.error || "Failed to resend code.");
        return;
      }
      setOtpTimer(60);
      setCanResend(false);
      toast("A new verification code was sent.", "success");
    } catch {
      setOtpError("Network error while resending verification code.");
    }
  }

  async function handleVerifyOtp(event: React.FormEvent) {
    event.preventDefault();
    setOtpError("");
    const code = enteredOtp.trim();
    if (!/^\d{6}$/.test(code)) {
      setOtpError("Enter the 6-digit code sent to your email.");
      return;
    }

    setOtpLoading(true);
    try {
      const verifyResponse = await fetch("/api/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "verify", email: caEmail.trim(), otp: code }),
      });
      const verifyData = (await verifyResponse.json().catch(() => ({}))) as { error?: string };
      if (!verifyResponse.ok) {
        setOtpError(verifyData.error || "Invalid verification code.");
        return;
      }

      const cred = await createUserWithEmailAndPassword(auth, caEmail.trim(), caPass);
      const token = await writeSession(cred.user.uid);
      startSessionWatcher(cred.user.uid, token);
      setStep("profile");
    } catch (error) {
      setOtpError(friendlyAuthError(error));
    } finally {
      setOtpLoading(false);
    }
  }

  async function handleSendPhoneOtp(event: React.FormEvent) {
    event.preventDefault();
    setPhoneError("");
    const normalized = phoneNumber.trim();
    if (!/^\+[1-9]\d{6,14}$/.test(normalized)) {
      setPhoneError("Enter phone number in E.164 format (example: +919876543210).");
      return;
    }

    setPhoneLoading(true);
    try {
      if (!recaptchaRef.current) {
        recaptchaRef.current = new RecaptchaVerifier(auth, "tracex-recaptcha", {
          size: "invisible",
        });
      }
      const confirmation = await signInWithPhoneNumber(auth, normalized, recaptchaRef.current);
      setPhoneConfirmation(confirmation);
      toast("SMS verification code sent via Firebase Phone Auth.", "success");
    } catch (error) {
      try {
        recaptchaRef.current?.clear();
      } catch {
        // Ignore cleanup errors.
      }
      recaptchaRef.current = null;
      setPhoneError(friendlyAuthError(error));
    } finally {
      setPhoneLoading(false);
    }
  }

  async function handleVerifyPhoneOtp(event: React.FormEvent) {
    event.preventDefault();
    if (!phoneConfirmation) return;
    setPhoneError("");
    setPhoneLoading(true);
    try {
      const cred = await phoneConfirmation.confirm(phoneOtp.trim());
      const token = await writeSession(cred.user.uid);
      startSessionWatcher(cred.user.uid, token);
      await routeAfterSignIn(cred.user.uid);
    } catch (error) {
      setPhoneError(friendlyAuthError(error));
    } finally {
      setPhoneLoading(false);
    }
  }

  async function allocateUniqueTraceXIdClient(): Promise<string> {
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const candidate = generateTraceXId();
      const snap = await getDocs(
        query(collection(db, "users"), where("tracexId", "==", candidate))
      );
      if (snap.empty) return candidate;
    }
    return generateTraceXId();
  }

  async function saveProfile(event: React.FormEvent) {
    event.preventDefault();
    setProfileError("");
    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      setProfileError("Enter your name (at least 2 characters).");
      return;
    }
    if (containsAbusiveContent(trimmedName)) {
      setProfileError(SAFETY_DISCLAIMER_TEXT);
      return;
    }

    const user = auth.currentUser;
    if (!user) {
      setProfileError("Session expired. Please sign in again.");
      return;
    }

    setProfileSaving(true);
    try {
      let tracexId = "";
      try {
        const idToken = await user.getIdToken();
        const setupData = await api.post<{ tracexId?: string }>(
          "/api/users/setup",
          { name: trimmedName, studyType, safetyAccepted: false },
          idToken
        );
        tracexId = setupData.tracexId || "";
      } catch {
        // Fallback if Firebase Admin env isn't configured locally.
        tracexId = await allocateUniqueTraceXIdClient();
      }

      const userRef = doc(db, "users", user.uid);
      const existingSnap = await getDoc(userRef);
      const existingData = existingSnap.exists() ? existingSnap.data() : null;
      const finalTraceXId =
        String(existingData?.tracexId || existingData?.traceId || "") ||
        tracexId ||
        (await allocateUniqueTraceXIdClient());

      await setDoc(
        userRef,
        {
          uid: user.uid,
          name: trimmedName,
          studyType,
          email: user.email || "",
          phoneNumber: user.phoneNumber || "",
          tracexId: finalTraceXId,
          ...(!existingSnap.exists() ? { subscriptionTier: "freemium", createdAt: Date.now() } : {}),
        },
        { merge: true }
      );
      setAssignedTraceXId(finalTraceXId);
      setStep("safety");
    } catch (error) {
      setProfileError(friendlyAuthError(error));
    } finally {
      setProfileSaving(false);
    }
  }

  async function acceptSafety() {
    setSafetyError("");
    if (!safetyChecked) {
      setSafetyError("You must accept the safety policy to continue.");
      return;
    }
    const user = auth.currentUser;
    if (!user) {
      setSafetyError("Session expired. Please sign in again.");
      return;
    }
    setSafetySaving(true);
    try {
      await setDoc(
        doc(db, "users", user.uid),
        { safetyAccepted: true, safetyAcceptedAt: Date.now() },
        { merge: true }
      );
      void router.push("/home");
    } catch (error) {
      setSafetyError(friendlyAuthError(error));
    } finally {
      setSafetySaving(false);
    }
  }

  function showUnavailableProvider(provider: string, requirement: string) {
    setProviderNotice(`${provider} sign-in is not yet configured. ${requirement}`);
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-black px-4 py-10 text-neutral-100">
      <div className="w-full max-w-md">
        <div id="tracex-recaptcha" />

        {step === "start" && (
          <div className="flex flex-col items-center text-center">
            <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl text-lg font-black text-white" style={{ background: "var(--primary)" }}>
              T
            </div>
            <h1 className="text-4xl font-semibold tracking-tight text-white sm:text-5xl">
              Welcome to TraceX
            </h1>
            <p className="mt-3 max-w-xs text-sm text-neutral-400">
              Focused study plans, deep-work sessions, and private progress tracking.
            </p>

            <div className="mt-10 flex w-full flex-col gap-3">
              <Button onClick={() => { setStep("signin"); setSiError(""); setProviderNotice(""); }} className="min-h-12 w-full">
                <Mail size={16} /> Continue with Email
              </Button>
              <Button variant="secondary" onClick={() => { setStep("phone"); setPhoneError(""); setProviderNotice(""); }} className="min-h-12 w-full">
                <Phone size={16} /> Continue with Phone OTP
              </Button>

              <div className="mt-2 grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    showUnavailableProvider(
                      "Apple",
                      "Enable Apple OAuth in Firebase Console and configure Apple Developer Service ID."
                    )
                  }
                  className="rounded-xl border border-neutral-800 bg-neutral-950 px-3 py-2.5 text-xs font-medium text-neutral-400 transition-colors hover:border-neutral-700 hover:text-white"
                >
                  Apple
                </button>
                <button
                  type="button"
                  onClick={() =>
                    showUnavailableProvider(
                      "Facebook",
                      "Enable Facebook OAuth in Firebase Console with App ID and App Secret."
                    )
                  }
                  className="rounded-xl border border-neutral-800 bg-neutral-950 px-3 py-2.5 text-xs font-medium text-neutral-400 transition-colors hover:border-neutral-700 hover:text-white"
                >
                  Facebook
                </button>
                <button
                  type="button"
                  onClick={() =>
                    showUnavailableProvider(
                      "Passkey",
                      "WebAuthn passkeys require a configured relying-party backend endpoint for challenge storage."
                    )
                  }
                  className="inline-flex items-center justify-center gap-1 rounded-xl border border-neutral-800 bg-neutral-950 px-3 py-2.5 text-xs font-medium text-neutral-400 transition-colors hover:border-neutral-700 hover:text-white"
                >
                  <Fingerprint size={13} /> Passkey
                </button>
              </div>

              {providerNotice && (
                <p role="status" className="rounded-xl border border-neutral-800 bg-neutral-950 px-3.5 py-2.5 text-left text-[11px] leading-relaxed text-neutral-300">
                  {providerNotice}
                </p>
              )}

              <button
                type="button"
                onClick={() => { setStep("create_form"); setCaError(""); setOtpFallbackNotice(""); }}
                className="mt-4 text-xs font-medium text-neutral-400 underline underline-offset-4 transition hover:text-white"
              >
                Create a new TraceX account
              </button>
            </div>
          </div>
        )}

        {step === "signin" && (
          <form onSubmit={handleSignIn} className="rounded-2xl border border-neutral-800 bg-[#0a0a0a] p-6">
            <h2 className="text-xl font-semibold text-white">Sign in</h2>
            <p className="mt-1 text-xs text-neutral-400">Enter your TraceX email and password.</p>
            <div className="mt-5 space-y-3">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-neutral-300" htmlFor="si-email">Email</label>
                <Input id="si-email" type="email" autoComplete="email" placeholder="you@example.com" value={siEmail} onChange={(e) => setSiEmail(e.target.value)} />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-neutral-300" htmlFor="si-pass">Password</label>
                <Input id="si-pass" type="password" autoComplete="current-password" placeholder="Password" value={siPass} onChange={(e) => setSiPass(e.target.value)} />
              </div>
            </div>
            {siError && <p role="alert" className="mt-3 text-xs text-red-400">{siError}</p>}
            <button
              type="button"
              onClick={() => { setStep("forgot"); setFpEmail(siEmail); setFpError(""); setFpDone(false); }}
              className="mt-3 inline-flex items-center gap-1.5 text-xs text-neutral-400 hover:text-white"
            >
              <KeyRound size={12} /> Forgot password?
            </button>
            <div className="mt-6 flex gap-2">
              <Button type="submit" disabled={siLoading} className="flex-1">
                {siLoading ? "Signing in..." : "Sign in"}
              </Button>
              <Button type="button" variant="secondary" onClick={() => setStep("start")}>
                <ArrowLeft size={14} /> Back
              </Button>
            </div>
          </form>
        )}

        {step === "forgot" && (
          <form onSubmit={handleForgotPassword} className="rounded-2xl border border-neutral-800 bg-[#0a0a0a] p-6">
            <h2 className="text-xl font-semibold text-white">Reset password</h2>
            <p className="mt-1 text-xs text-neutral-400">
              We will send a secure password-reset link via Firebase Authentication.
            </p>
            <div className="mt-5">
              <label className="mb-1.5 block text-xs font-medium text-neutral-300" htmlFor="fp-email">Email</label>
              <Input id="fp-email" type="email" value={fpEmail} onChange={(e) => setFpEmail(e.target.value)} placeholder="you@example.com" />
            </div>
            {fpError && <p role="alert" className="mt-3 text-xs text-red-400">{fpError}</p>}
            {fpDone && <p role="status" className="mt-3 text-xs text-emerald-400">Check your inbox for the reset link.</p>}
            <div className="mt-6 flex gap-2">
              <Button type="submit" disabled={fpLoading} className="flex-1">
                {fpLoading ? "Sending..." : "Send reset link"}
              </Button>
              <Button type="button" variant="secondary" onClick={() => setStep("signin")}>
                Back
              </Button>
            </div>
          </form>
        )}

        {step === "create_form" && (
          <form onSubmit={handleStartCreate} className="rounded-2xl border border-neutral-800 bg-[#0a0a0a] p-6">
            <h2 className="text-xl font-semibold text-white">Create account</h2>
            <p className="mt-1 text-xs text-neutral-400">Sign up with email and password.</p>
            <div className="mt-5 space-y-3">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-neutral-300" htmlFor="ca-email">Email</label>
                <Input id="ca-email" type="email" autoComplete="email" placeholder="you@example.com" value={caEmail} onChange={(e) => setCaEmail(e.target.value)} />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-neutral-300" htmlFor="ca-pass">Password</label>
                <Input id="ca-pass" type="password" autoComplete="new-password" placeholder="At least 6 characters" value={caPass} onChange={(e) => setCaPass(e.target.value)} />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-neutral-300" htmlFor="ca-pass2">Confirm password</label>
                <Input id="ca-pass2" type="password" autoComplete="new-password" placeholder="Repeat password" value={caPass2} onChange={(e) => setCaPass2(e.target.value)} />
              </div>
            </div>
            {caError && <p role="alert" className="mt-3 text-xs text-red-400">{caError}</p>}
            {otpFallbackNotice && <p role="status" className="mt-3 text-[11px] text-amber-300">{otpFallbackNotice}</p>}
            <div className="mt-6 flex gap-2">
              <Button type="submit" disabled={caLoading} className="flex-1">
                {caLoading ? "Sending..." : "Continue"}
              </Button>
              <Button type="button" variant="secondary" onClick={() => setStep("start")}>
                Back
              </Button>
            </div>
          </form>
        )}

        {step === "create_otp" && (
          <form onSubmit={handleVerifyOtp} className="rounded-2xl border border-neutral-800 bg-[#0a0a0a] p-6">
            <h2 className="text-xl font-semibold text-white">Verify email</h2>
            <p className="mt-1 text-xs text-neutral-400">
              Enter the 6-digit code sent to {caEmail}.
            </p>
            <div className="mt-5">
              <Input
                inputMode="numeric"
                maxLength={6}
                placeholder="000000"
                value={enteredOtp}
                onChange={(e) => setEnteredOtp(e.target.value.replace(/\D/g, ""))}
                className="text-center font-mono text-lg tracking-[0.4em]"
              />
            </div>
            {otpError && <p role="alert" className="mt-3 text-xs text-red-400">{otpError}</p>}
            <div className="mt-4 flex items-center justify-between text-xs text-neutral-400">
              <span>{canResend ? "Didn't receive a code?" : `Resend available in ${otpTimer}s`}</span>
              <button
                type="button"
                disabled={!canResend}
                onClick={() => void handleResendOtp()}
                className="font-semibold text-white disabled:opacity-40"
              >
                Resend
              </button>
            </div>
            <div className="mt-6 flex gap-2">
              <Button type="submit" disabled={otpLoading} className="flex-1">
                {otpLoading ? "Verifying..." : "Verify & Create"}
              </Button>
              <Button type="button" variant="secondary" onClick={() => setStep("create_form")}>
                Back
              </Button>
            </div>
          </form>
        )}

        {step === "phone" && (
          <div className="rounded-2xl border border-neutral-800 bg-[#0a0a0a] p-6">
            <h2 className="text-xl font-semibold text-white">Phone verification</h2>
            <p className="mt-1 text-xs text-neutral-400">
              Uses Firebase Phone Authentication with SMS OTP.
            </p>
            {!phoneConfirmation ? (
              <form onSubmit={handleSendPhoneOtp} className="mt-5 space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-neutral-300" htmlFor="phone-input">
                    Phone number (with country code)
                  </label>
                  <Input
                    id="phone-input"
                    type="tel"
                    placeholder="+919876543210"
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                  />
                </div>
                {phoneError && <p role="alert" className="text-xs text-red-400">{phoneError}</p>}
                <div className="flex gap-2">
                  <Button type="submit" disabled={phoneLoading} className="flex-1">
                    {phoneLoading ? "Sending..." : "Send OTP"}
                  </Button>
                  <Button type="button" variant="secondary" onClick={() => setStep("start")}>
                    Back
                  </Button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleVerifyPhoneOtp} className="mt-5 space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-medium text-neutral-300" htmlFor="phone-otp">
                    6-digit SMS code
                  </label>
                  <Input
                    id="phone-otp"
                    inputMode="numeric"
                    maxLength={6}
                    value={phoneOtp}
                    onChange={(e) => setPhoneOtp(e.target.value.replace(/\D/g, ""))}
                    className="text-center font-mono text-lg tracking-[0.4em]"
                  />
                </div>
                {phoneError && <p role="alert" className="text-xs text-red-400">{phoneError}</p>}
                <div className="flex gap-2">
                  <Button type="submit" disabled={phoneLoading} className="flex-1">
                    {phoneLoading ? "Verifying..." : "Verify & Continue"}
                  </Button>
                  <Button type="button" variant="secondary" onClick={() => setPhoneConfirmation(null)}>
                    Change number
                  </Button>
                </div>
              </form>
            )}
          </div>
        )}

        {step === "profile" && (
          <form onSubmit={saveProfile} className="rounded-2xl border border-neutral-800 bg-[#0a0a0a] p-6">
            <h2 className="text-xl font-semibold text-white">Complete your profile</h2>
            <p className="mt-1 text-xs text-neutral-400">
              TraceX will generate a unique 10-character ID for your account.
            </p>
            <div className="mt-5 space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium text-neutral-300" htmlFor="profile-name">
                  Full name
                </label>
                <Input
                  id="profile-name"
                  placeholder="Your name"
                  maxLength={60}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium text-neutral-300" htmlFor="profile-type">
                  Learner category
                </label>
                <Select
                  id="profile-type"
                  value={studyType}
                  onChange={(e) => setStudyType(e.target.value as UserType)}
                >
                  {USER_TYPES.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </Select>
              </div>
            </div>
            {profileError && <p role="alert" className="mt-3 text-xs text-red-400">{profileError}</p>}
            <Button type="submit" disabled={profileSaving} className="mt-6 w-full">
              {profileSaving ? "Saving profile..." : "Continue"}
            </Button>
          </form>
        )}

        {step === "safety" && (
          <div className="rounded-2xl border border-neutral-800 bg-[#0a0a0a] p-6">
            <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-neutral-900" style={{ color: "var(--primary)" }}>
              <ShieldCheck size={20} />
            </div>
            <h2 className="text-xl font-semibold text-white">Safety policy</h2>
            {assignedTraceXId && (
              <p className="mt-2 text-xs text-neutral-400">
                Your unique TraceX ID:{" "}
                <code className="rounded border border-neutral-700 px-1.5 py-0.5 font-mono text-white">
                  {assignedTraceXId}
                </code>
              </p>
            )}
            <div className="mt-4 rounded-xl border border-neutral-800 bg-neutral-950 p-4 text-sm text-neutral-200">
              {SAFETY_DISCLAIMER_TEXT}
            </div>
            <label className="mt-4 flex cursor-pointer items-start gap-2.5 text-xs text-neutral-300">
              <input
                type="checkbox"
                checked={safetyChecked}
                onChange={(e) => setSafetyChecked(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[var(--primary)]"
              />
              <span>
                I acknowledge and agree to follow TraceX community safety rules.
              </span>
            </label>
            {safetyError && <p role="alert" className="mt-3 text-xs text-red-400">{safetyError}</p>}
            <Button
              type="button"
              onClick={() => void acceptSafety()}
              disabled={safetySaving || !safetyChecked}
              className="mt-6 w-full"
            >
              {safetySaving ? "Finishing setup..." : "Accept & Enter TraceX"}
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
