"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, KeyRound, Loader2, LogOut, Shield } from "lucide-react";
import type { StoreSettings } from "@/db/schema";
import { secureFetch, setClientCsrfToken } from "@/lib/client-security";
import { localizeSettings } from "@/lib/i18n";
import { SiteHeader } from "./SiteHeader";
import { SiteFooter } from "./SiteFooter";
import { ShoppingBagDrawer } from "./ShoppingBagDrawer";
import { useStore } from "./StoreProvider";

interface AccountUser { id: number; email: string; displayName: string; role: string; }
interface AccountOrder { orderNumber: string; status: string; totalCents: number; createdAt: string; items: { slug: string; title: string; quantity: number }[]; }
interface AccountSession { id: number; userAgent: string; ipAddress: string; lastSeenAt: string; createdAt: string; expiresAt: string; isCurrent: boolean; }

type AccountMode = "login" | "register" | "forgot";

const COPY = {
  en: {
    back: "Back to SCENTSABAD", title: "Your account", subtitle: "Create an account to manage orders, or sign in securely.",
    login: "Sign in", register: "Create account", forgot: "Forgot password?", name: "Full name", email: "Email address", password: "Password", confirm: "Confirm password", signInButton: "Sign in", registerButton: "Create account", google: "Continue with Google", googleUnavailable: "Google sign-in is not configured yet.", passwordHelp: "At least 12 characters with upper and lowercase letters, a number and a symbol.",
    mfaTitle: "Two-step verification", mfaHelp: "Enter your current 6-digit authenticator code or a one-use recovery code.", otp: "Authenticator code", recovery: "One-use recovery code", verify: "Verify and continue", verifyTitle: "Verify your email", verifyHelp: "We sent a single-use verification link to your email address.", resend: "Resend verification email", resetRequest: "Send reset link", resetTitle: "Choose a new password", resetButton: "Reset password",
    overview: "Account overview", greeting: "Welcome", orders: "Your orders", noOrders: "No orders have been placed from this account yet.", track: "Track order", sessions: "Signed-in devices", revoke: "Sign out", revokeOthers: "Sign out all other devices", mfa: "Authenticator MFA", enabled: "Enabled", notEnabled: "Not enabled", enableMfa: "Set up an authenticator", disableMfa: "Disable authenticator", qrInstruction: "Scan with an RFC 6238-compatible authenticator app.", manualKey: "Manual setup key", confirmMfa: "Verify setup", saveRecovery: "Save these recovery codes in a secure place. They are displayed only once.", savedCodes: "I saved these codes", changePassword: "Change password", currentPassword: "Current password", newPassword: "New password", savePassword: "Update password", stepUp: "Confirm with a current 6-digit authenticator code before changing your password.",
    generic: "We could not complete that request. Please try again.", invalidToken: "This link is invalid, expired, or already used.", sent: "If an eligible account uses this address, an email will be sent.", providerMissing: "Secure email is not configured yet. Contact the store administrator.", passwordsMismatch: "The passwords do not match.", success: "Your account was updated.", logout: "Sign out", googleConflict: "This email already has a password account. Sign in to that account first; accounts are never automatically linked.", accountStatus: "Email verified · Customer account", storeSupport: "Need help? Contact our concierge."
  },
  ur: {
    back: "SCENTSABAD پر واپس جائیں", title: "آپ کا اکاؤنٹ", subtitle: "آرڈرز دیکھنے کے لیے اکاؤنٹ بنائیں یا محفوظ طریقے سے لاگ اِن کریں۔",
    login: "لاگ اِن", register: "اکاؤنٹ بنائیں", forgot: "پاس ورڈ بھول گئے؟", name: "مکمل نام", email: "ای میل ایڈریس", password: "پاس ورڈ", confirm: "پاس ورڈ دوبارہ درج کریں", signInButton: "لاگ اِن کریں", registerButton: "اکاؤنٹ بنائیں", google: "گوگل کے ذریعے جاری رکھیں", googleUnavailable: "گوگل لاگ اِن ابھی ترتیب نہیں دیا گیا۔", passwordHelp: "کم از کم 12 حروف، بڑے اور چھوٹے حروف، ایک عدد اور ایک علامت شامل کریں۔",
    mfaTitle: "دو مرحلہ تصدیق", mfaHelp: "مصدقہ ایپ کا موجودہ 6 ہندسوں کا کوڈ یا ایک بار استعمال ہونے والا ریکوری کوڈ درج کریں۔", otp: "مصدقہ ایپ کا کوڈ", recovery: "ایک بار استعمال ہونے والا ریکوری کوڈ", verify: "تصدیق کر کے جاری رکھیں", verifyTitle: "ای میل کی تصدیق کریں", verifyHelp: "آپ کے ای میل پتے پر یک وقتی تصدیقی لنک بھیج دیا گیا ہے۔", resend: "تصدیقی ای میل دوبارہ بھیجیں", resetRequest: "پاس ورڈ ری سیٹ لنک بھیجیں", resetTitle: "نیا پاس ورڈ منتخب کریں", resetButton: "پاس ورڈ ری سیٹ کریں",
    overview: "اکاؤنٹ کا جائزہ", greeting: "خوش آمدید", orders: "آپ کے آرڈرز", noOrders: "اس اکاؤنٹ سے ابھی کوئی آرڈر نہیں دیا گیا۔", track: "آرڈر ٹریک کریں", sessions: "لاگ اِن ڈیوائسز", revoke: "سائن آؤٹ", revokeOthers: "دیگر ڈیوائسز سے سائن آؤٹ", mfa: "مصدقہ ایپ کی حفاظت", enabled: "فعال", notEnabled: "فعال نہیں", enableMfa: "مصدقہ ایپ قائم کریں", disableMfa: "مصدقہ ایپ بند کریں", qrInstruction: "کسی بھی RFC 6238 مصدقہ ایپ سے کوڈ اسکین کریں۔", manualKey: "دستی سیٹ اپ کلید", confirmMfa: "سیٹ اپ کی تصدیق", saveRecovery: "یہ ریکوری کوڈز محفوظ جگہ پر رکھیں۔ یہ صرف ایک بار دکھائے جائیں گے۔", savedCodes: "کوڈز محفوظ کر لیے", changePassword: "پاس ورڈ تبدیل کریں", currentPassword: "موجودہ پاس ورڈ", newPassword: "نیا پاس ورڈ", savePassword: "پاس ورڈ اپڈیٹ کریں", stepUp: "پاس ورڈ تبدیل کرنے سے پہلے مصدقہ ایپ کا تازہ 6 ہندسوں کا کوڈ درج کریں۔",
    generic: "درخواست مکمل نہیں ہو سکی۔ دوبارہ کوشش کریں۔", invalidToken: "یہ لنک غلط، زائد المیعاد یا پہلے ہی استعمال ہو چکا ہے۔", sent: "اگر اس ای میل پر اکاؤنٹ موجود ہے تو پیغام بھیج دیا جائے گا۔", providerMissing: "محفوظ ای میل سروس ترتیب نہیں دی گئی۔ اسٹور انتظامیہ سے رابطہ کریں۔", passwordsMismatch: "دونوں پاس ورڈ ایک جیسے نہیں ہیں۔", success: "آپ کا اکاؤنٹ اپڈیٹ ہو گیا۔", logout: "سائن آؤٹ", googleConflict: "اس ای میل سے پاس ورڈ والا اکاؤنٹ پہلے سے موجود ہے۔ پہلے اسی اکاؤنٹ میں لاگ اِن کریں؛ اکاؤنٹس خودکار طور پر نہیں جوڑے جاتے۔", accountStatus: "ای میل تصدیق شدہ · کسٹمر اکاؤنٹ", storeSupport: "مدد کے لیے ہمارے مشاورتی مرکز سے رابطہ کریں۔"
  }
} as const;

export function AccountClient({ settings: rawSettings, verifyToken = "", resetToken = "", initialMessage = "" }: { settings: StoreSettings; verifyToken?: string; resetToken?: string; initialMessage?: string }) {
  const { isUrdu, lang, showToast } = useStore();
  const t = COPY[lang];
  const settings = localizeSettings(rawSettings, lang);
  const [mode, setMode] = useState<AccountMode>(resetToken ? "forgot" : "login");
  const [user, setUser] = useState<AccountUser | null>(null);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [stepUpOtp, setStepUpOtp] = useState("");
  const [otp, setOtp] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [challenge, setChallenge] = useState(false);
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState(() => initialMessage === "google_success" ? t.success : "");
  const [error, setError] = useState(() => {
    if (initialMessage === "google_link_required") return t.googleConflict;
    if (initialMessage === "google_unavailable") return t.googleUnavailable;
    return "";
  });
  const [orders, setOrders] = useState<AccountOrder[]>([]);
  const [sessions, setSessions] = useState<AccountSession[]>([]);
  const [mfaEnabled, setMfaEnabled] = useState(false);
  const [mfaSetup, setMfaSetup] = useState<{ qrDataUrl: string; secret: string } | null>(null);
  const [mfaCode, setMfaCode] = useState("");
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [verificationPending, setVerificationPending] = useState(false);
  const [verificationCode, setVerificationCode] = useState("");
  const [retryAvailable, setRetryAvailable] = useState(false);
  const [previewVerificationCode, setPreviewVerificationCode] = useState("");

  const loadAccount = useCallback(async () => {
    const sessionRes = await fetch("/api/account/session", { cache: "no-store" });
    if (!sessionRes.ok) { setUser(null); return; }
    const session = await sessionRes.json();
    if (!session.authenticated) { setUser(null); return; }
    setClientCsrfToken(session.csrfToken, "user");
    setUser(session.user);
    setMfaEnabled(Boolean(session.mfaEnabled));
    const [orderRes, deviceRes] = await Promise.all([
      fetch("/api/account/orders", { cache: "no-store" }),
      fetch("/api/account/sessions", { cache: "no-store" }),
    ]);
    if (orderRes.ok) setOrders((await orderRes.json()).orders ?? []);
    if (deviceRes.ok) setSessions((await deviceRes.json()).sessions ?? []);
  }, []);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    const initialize = async () => {
      try {
        const res = await fetch("/api/auth/google/status", { cache: "no-store", signal: controller.signal });
        const data = await res.json();
        if (active) setGoogleEnabled(Boolean(data.enabled));
      } catch { /* Provider availability remains unavailable when the request fails. */ }
      if (active) void loadAccount();
    };
    void initialize();
    return () => { active = false; controller.abort(); };
  }, [loadAccount]);

  useEffect(() => {
    if (!verifyToken) return;
    let active = true;
    const controller = new AbortController();
    const run = async () => {
      try {
        const res = await secureFetch("/api/account/verify-email", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: verifyToken }), signal: controller.signal });
        const data = await res.json();
        if (!active) return;
        if (!res.ok) { setError(t.invalidToken); return; }
        setClientCsrfToken(data.csrfToken, "user");
        setVerificationPending(false);
        setMessage(t.success);
        await loadAccount();
      } catch { if (active) setError(t.generic); }
    };
    void run();
    return () => { active = false; controller.abort(); };
  }, [verifyToken, loadAccount, t.generic, t.invalidToken, t.success]);

  const initialGoogleMessage = initialMessage === "google_success";
  const initialMfaChallenge = initialMessage === "mfa_required";
  const showMfaChallenge = challenge || initialMfaChallenge;

  const sendForm = async (e: React.FormEvent) => {
    e.preventDefault(); setError(""); setMessage(""); setLoading(true);
    try {
      if (resetToken) {
        if (newPassword !== confirmation) throw new Error(t.passwordsMismatch);
        const r = await secureFetch("/api/account/reset-password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: resetToken, password: newPassword }) });
        const d = await r.json(); if (!r.ok) throw new Error(d.error || t.invalidToken);
        setMessage(d.message || t.success); setMode("login"); return;
      }
      if (mode === "forgot") {
        const endpoint = resetToken ? "/api/account/reset-password" : "/api/account/forgot-password";
        if (!resetToken) {
          const r = await secureFetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) });
          const d = await r.json(); if (!r.ok) throw new Error(d.error || t.generic); setMessage(d.message || t.sent); return;
        }
      }
      if (mode === "register") {
        if (password !== confirmation) throw new Error(t.passwordsMismatch);
        const r = await secureFetch("/api/account/register", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ displayName: name, email, password }) });
        const d = await r.json();
        if (d.verificationRequired) setVerificationPending(true);
        if (d.previewVerificationCode) {
          setPreviewVerificationCode(d.previewVerificationCode);
          setVerificationCode(d.previewVerificationCode);
        }
        if (!r.ok) {
          const transient = d.code === "UNAVAILABLE" || d.code === "NETWORK_ERROR";
          throw new Error(transient ? t.generic : d.error || t.generic);
        }
        setMessage(d.message || t.verifyHelp);
        return;
      }
      const r = await secureFetch("/api/account/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
      const d = await r.json();
      if (d.requiresVerification) {
        setVerificationPending(true);
        setError(d.error || t.verifyHelp);
        return;
      }
      if (!r.ok) throw new Error(d.error || t.generic);
      if (d.requiresMfa) { setChallenge(true); return; }
      setClientCsrfToken(d.csrfToken, "user"); await loadAccount(); showToast(t.success, "success"); setRetryAvailable(false);
    } catch (err) {
      const raw = err instanceof Error ? err.message : "";
      // A transient outage is worth retrying; validation/provider errors are not.
      setRetryAvailable(/temporarily unavailable|Could not reach the server/i.test(raw));
      setError(raw || t.generic);
    }
    finally { setLoading(false); }
  };

  const verifyEmailCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await secureFetch("/api/account/verify-email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code: verificationCode }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t.invalidToken);
      setClientCsrfToken(data.csrfToken, "user");
      setVerificationCode("");
      setVerificationPending(false);
      setMessage(t.success);
      await loadAccount();
      showToast(t.success, "success");
    } catch (err) {
      setError(err instanceof Error ? err.message : t.generic);
    } finally {
      setLoading(false);
    }
  };

  const verifyChallenge = async (e: React.FormEvent) => {
    e.preventDefault(); setError(""); setLoading(true);
    try {
      const credentials = otp ? { code: otp } : { recoveryCode };
      const r = await secureFetch("/api/account/mfa/challenge", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(credentials) });
      const d = await r.json(); if (!r.ok) throw new Error(d.error || t.generic);
      setClientCsrfToken(d.csrfToken, "user"); setChallenge(false); setOtp(""); setRecoveryCode(""); await loadAccount(); showToast(t.success, "success");
    } catch (err) { setError(err instanceof Error ? err.message : t.generic); }
    finally { setLoading(false); }
  };

  const resendVerification = async () => {
    setError(""); setMessage("");
    try {
      const r = await secureFetch("/api/account/resend-verification", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || t.generic);
      if (d.verificationRequired) setVerificationPending(true);
      if (d.previewVerificationCode) {
        setPreviewVerificationCode(d.previewVerificationCode);
        setVerificationCode(d.previewVerificationCode);
      }
      setMessage(d.message || t.sent);
    }
    catch (err) { setError(err instanceof Error ? err.message : t.generic); }
  };

  const setupMfa = async () => {
    setError("");
    try { const r = await secureFetch("/api/account/mfa/setup", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}) }); const d = await r.json(); if (!r.ok) throw new Error(d.error || t.generic); setMfaSetup({ qrDataUrl: d.qrDataUrl, secret: d.secret }); }
    catch (err) { setError(err instanceof Error ? err.message : t.generic); }
  };

  const confirmMfa = async (e: React.FormEvent) => {
    e.preventDefault();
    try { const r = await secureFetch("/api/account/mfa/enroll", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: mfaCode }) }); const d = await r.json(); if (!r.ok) throw new Error(d.error || t.generic); setRecoveryCodes(d.recoveryCodes ?? []); setMfaEnabled(true); setMfaSetup(null); setMfaCode(""); await loadAccount(); }
    catch (err) { setError(err instanceof Error ? err.message : t.generic); }
  };

  const disableMfa = async () => {
    const code = window.prompt(isUrdu ? "مصدقہ ایپ کا موجودہ کوڈ درج کریں" : "Enter the current authenticator code");
    if (!code) return;
    const r = await secureFetch("/api/account/mfa/disable", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) });
    const d = await r.json(); if (!r.ok) { setError(d.error || t.generic); return; }
    setMfaEnabled(false); setClientCsrfToken(null, "user"); setUser(null); await loadAccount();
  };

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault(); setError(""); setMessage("");
    if (newPassword !== confirmation) { setError(t.passwordsMismatch); return; }
    try {
      if (mfaEnabled) {
        if (!/^\d{6}$/.test(stepUpOtp)) { setError(t.stepUp); return; }
        const step = await secureFetch("/api/account/mfa/step-up", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: stepUpOtp }) });
        const sd = await step.json(); if (!step.ok) throw new Error(sd.error || t.generic);
      }
      const r = await secureFetch("/api/account/password", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ currentPassword, newPassword }) });
      const d = await r.json(); if (!r.ok) throw new Error(d.error || t.generic);
      setClientCsrfToken(d.csrfToken, "user"); setCurrentPassword(""); setNewPassword(""); setConfirmation(""); setStepUpOtp(""); setMessage(t.success); await loadAccount();
    } catch (err) { setError(err instanceof Error ? err.message : t.generic); }
  };

  const logout = async () => { const r = await secureFetch("/api/account/logout", { method: "POST" }); if (r.ok) { setClientCsrfToken(null, "user"); setUser(null); setOrders([]); setSessions([]); } };
  const revokeSession = async (id: number) => { const r = await secureFetch("/api/account/sessions", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) }); if (r.ok) await loadAccount(); };
  const revokeOthers = async () => { const r = await secureFetch("/api/account/sessions", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ allOther: true }) }); if (r.ok) { setClientCsrfToken(null, "user"); setUser(null); setSessions([]); } };

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#141413]">
      <SiteHeader settings={settings} />
      <main className="max-w-5xl w-full mx-auto flex-1 px-5 sm:px-8 py-12 sm:py-16">
        <Link href="/" className="text-xs text-[#78756E] hover:text-[#141413]">← {t.back}</Link>
        {error && (
          <div role="alert" className="max-w-2xl mx-auto mt-5 border border-red-200 bg-red-50 p-3 text-sm text-red-800 flex flex-wrap items-center justify-between gap-3">
            <span>{error}</span>
            {retryAvailable && !loading && (
              <button
                type="button"
                onClick={() => void sendForm({ preventDefault() {} } as React.FormEvent)}
                className="shrink-0 bg-[#141413] text-white px-4 py-1.5 text-[11px] uppercase tracking-[0.14em] hover:bg-[#2E2D2A] transition-colors"
              >
                {isUrdu ? "دوبارہ کوشش کریں" : "Try again"}
              </button>
            )}
          </div>
        )}
        {message && <p role="status" className="max-w-2xl mx-auto mt-5 border border-[#E6E3DC] bg-[#F7F6F2] p-3 text-sm">{message}</p>}

        {!user ? (
          <section className="max-w-xl mx-auto mt-8 bg-[#F7F6F2] border border-[#E6E3DC] p-6 sm:p-10">
            <p className="text-[10px] uppercase tracking-[0.2em] text-[#827F79]">SCENTSABAD · CLIENT ACCOUNT</p>
            <h1 className="font-display text-4xl font-light mt-2">{verificationPending ? t.verifyTitle : showMfaChallenge ? t.mfaTitle : resetToken ? t.resetTitle : t.title}</h1>
            <p className="mt-3 text-sm text-[#625F59]">{verificationPending && previewVerificationCode ? (isUrdu ? "پیش نظارے کا موڈ: کوئی بیرونی ای میل نہیں بھیجی گئی۔ نیچے دیا گیا کوڈ استعمال کریں۔" : "Preview mode: no external email was sent. Use the code shown below.") : verificationPending ? t.verifyHelp : showMfaChallenge ? t.mfaHelp : t.subtitle}</p>
            {verificationPending ? (
              <form onSubmit={verifyEmailCode} className="mt-6 space-y-4">
                <p className="text-xs text-[#68645E]" dir="ltr">{email}</p>
                {previewVerificationCode && (
                  <div className="border border-[#CBBE91] bg-[#FFF9E8] p-4 text-center">
                    <p className="text-[10px] uppercase tracking-[.14em] text-[#75653B]">{isUrdu ? "پیش نظارے کا تصدیقی کوڈ" : "Preview verification code"}</p>
                    <strong dir="ltr" className="mt-1 block font-mono text-2xl tracking-[.3em]">{previewVerificationCode}</strong>
                    <p className="mt-1 text-[11px] text-[#75653B]">{isUrdu ? "صرف پیش نظارے کے لیے — کوئی ای میل نہیں بھیجی گئی۔" : "For preview only — no email was sent."}</p>
                  </div>
                )}
                <label className="block text-sm">{t.otp}
                  <input required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} dir="ltr" value={verificationCode} onChange={(e) => setVerificationCode(e.target.value.replace(/\D/g, ""))} placeholder="000000" className="mt-1 w-full p-3 border border-[#DCD8CE] bg-white font-mono text-xl tracking-[0.35em]" />
                </label>
                <p className="text-xs text-[#78756E]">{isUrdu ? "تصدیقی کوڈ 10 منٹ میں ختم ہو جائے گا۔" : "The 6-digit code expires in 10 minutes. The backup link expires in 30 minutes."}</p>
                <button disabled={loading} className="w-full bg-[#141413] text-white py-3 disabled:opacity-50">{loading ? <Loader2 className="mx-auto animate-spin"/> : t.verify}</button>
                <button type="button" onClick={() => void resendVerification()} className="w-full text-xs text-[#68645E] underline">{t.resend}</button>
              </form>
            ) : showMfaChallenge ? (
              <form onSubmit={verifyChallenge} className="mt-6 space-y-4">
                <label className="block text-sm">{t.otp}<input required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} dir="ltr" value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))} className="mt-1 w-full p-3 border border-[#DCD8CE] bg-white font-mono" /></label>
                <div className="text-center text-xs text-[#888]">— {isUrdu ? "یا" : "or"} —</div>
                <label className="block text-sm">{t.recovery}<input dir="ltr" autoComplete="one-time-code" value={recoveryCode} onChange={(e) => setRecoveryCode(e.target.value)} className="mt-1 w-full p-3 border border-[#DCD8CE] bg-white font-mono" /></label>
                <button disabled={loading} className="w-full bg-[#141413] text-white py-3">{loading ? <Loader2 className="mx-auto animate-spin"/> : t.verify}</button>
              </form>
            ) : (
              <>
                {!verifyToken && !resetToken && <div className="flex gap-5 mt-7 border-b border-[#D8D4CC]">
                  <button onClick={() => setMode("login")} className={`pb-3 text-sm ${mode === "login" ? "border-b-2 border-[#141413]" : "text-[#888]"}`}>{t.login}</button>
                  <button onClick={() => setMode("register")} className={`pb-3 text-sm ${mode === "register" ? "border-b-2 border-[#141413]" : "text-[#888]"}`}>{t.register}</button>
                  <button onClick={() => setMode("forgot")} className={`pb-3 text-sm ${mode === "forgot" ? "border-b-2 border-[#141413]" : "text-[#888]"}`}>{t.forgot}</button>
                </div>}
                {verifyToken ? <div className="pt-6"><button type="button" onClick={() => { void secureFetch("/api/account/verify-email", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: verifyToken }) }).then(async (r) => { const d = await r.json(); if (!r.ok) throw new Error(d.error); setClientCsrfToken(d.csrfToken, "user"); await loadAccount(); setMessage(t.success); }).catch((e) => setError(e.message || t.generic)); }} className="w-full bg-[#141413] text-white p-3">{t.verify}</button></div> : <form onSubmit={sendForm} className="mt-6 space-y-4">
                  {mode === "register" && <label className="block text-sm">{t.name}<input required minLength={2} maxLength={80} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className="mt-1 w-full p-3 border border-[#DCD8CE] bg-white" /></label>}
                  <label className="block text-sm">{t.email}<input required type="email" maxLength={120} autoComplete="email" dir="ltr" value={email} onChange={(e) => setEmail(e.target.value)} className="mt-1 w-full p-3 border border-[#DCD8CE] bg-white" /></label>
                  {mode === "login" && <label className="block text-sm">{t.password}<input required type="password" autoComplete="current-password" maxLength={200} dir="ltr" value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1 w-full p-3 border border-[#DCD8CE] bg-white" /></label>}
                  {mode === "register" && <><label className="block text-sm">{t.password}<input required minLength={12} type="password" autoComplete="new-password" dir="ltr" value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1 w-full p-3 border border-[#DCD8CE] bg-white"/><small className="text-[#78756E]">{t.passwordHelp}</small></label><label className="block text-sm">{t.confirm}<input required type="password" autoComplete="new-password" dir="ltr" value={confirmation} onChange={(e) => setConfirmation(e.target.value)} className="mt-1 w-full p-3 border border-[#DCD8CE] bg-white"/></label></>}
                  {mode === "forgot" && resetToken && <><label className="block text-sm">{t.newPassword}<input required minLength={12} type="password" autoComplete="new-password" dir="ltr" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="mt-1 w-full p-3 border border-[#DCD8CE] bg-white"/></label><label className="block text-sm">{t.confirm}<input required type="password" autoComplete="new-password" dir="ltr" value={confirmation} onChange={(e) => setConfirmation(e.target.value)} className="mt-1 w-full p-3 border border-[#DCD8CE] bg-white"/></label></>}
                  <button disabled={loading} className="w-full bg-[#141413] text-white py-3 disabled:opacity-50">{loading ? <Loader2 className="mx-auto animate-spin"/> : resetToken ? t.resetButton : mode === "register" ? t.registerButton : mode === "forgot" ? t.resetRequest : t.signInButton}</button>
                  {mode === "login" && googleEnabled && <a href="/api/auth/google/start" className="block text-center w-full bg-white border border-[#DCD8CE] py-3 text-sm">{t.google}</a>}
                  {mode === "login" && !googleEnabled && <p className="text-center text-xs text-[#888]">{t.googleUnavailable}</p>}
                </form>}
                {mode === "login" && !challenge && !resetToken && <div className="mt-5 text-center"><button type="button" onClick={() => { void secureFetch("/api/account/resend-verification", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) }).then(async (r) => { const d = await r.json(); setMessage(d.message || t.sent); }).catch(() => setError(t.generic)); }} className="text-xs text-[#68645E] underline">{t.resend}</button></div>}
              </>
            )}
            <p className="mt-6 pt-4 border-t border-[#E6E3DC] text-center text-xs text-[#827F79]">{t.storeSupport} <Link href="/contact" className="underline underline-offset-2">{isUrdu ? "رابطہ" : "Contact"}</Link></p>
          </section>
        ) : (
          <section className="mt-8 grid grid-cols-1 lg:grid-cols-[1.35fr_.65fr] gap-8">
            <div>
              <div className="flex justify-between items-start gap-3"><div><p className="text-xs uppercase tracking-[.18em] text-[#827F79]">{t.accountStatus}</p><h1 className="font-display text-4xl mt-2">{t.greeting}, {user.displayName}</h1><p dir="ltr" className="text-sm text-[#666]">{user.email}</p></div><button onClick={() => void logout()} className="flex items-center gap-2 px-4 py-2 bg-[#141413] text-white text-sm"><LogOut size={15}/>{t.logout}</button></div>
              <h2 className="mt-10 mb-4 text-lg">{t.orders}</h2>
              {orders.length === 0 ? <p className="text-sm text-[#888]">{t.noOrders}</p> : orders.map((order) => <article key={order.orderNumber} className="mb-3 p-4 border border-[#E6E3DC] bg-[#FAF9F6]"><div className="flex justify-between gap-3"><b dir="ltr">{order.orderNumber}</b><span>{order.status}</span></div><p className="text-sm mt-2">{order.items.map((i) => `${i.quantity} × ${i.title}`).join(" · ")}</p><p dir="ltr" className="text-sm mt-1">{new Intl.NumberFormat(undefined,{style:"currency",currency:settings.currencyCode||"USD"}).format(order.totalCents/100)}</p><Link href={`/track?ref=${encodeURIComponent(order.orderNumber)}&email=${encodeURIComponent(user.email)}`} className="text-xs underline mt-2 inline-block">{t.track}</Link></article>)}
              <form onSubmit={changePassword} className="mt-8 p-5 border border-[#E6E3DC] space-y-3"><h2 className="font-medium">{t.changePassword}</h2><input type="password" required autoComplete="current-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} placeholder={t.currentPassword} className="w-full border border-[#DCD8CE] p-2.5 text-sm"/><input type="password" required minLength={12} autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder={t.newPassword} className="w-full border border-[#DCD8CE] p-2.5 text-sm"/><input type="password" required autoComplete="new-password" value={confirmation} onChange={(e) => setConfirmation(e.target.value)} placeholder={t.confirm} className="w-full border border-[#DCD8CE] p-2.5 text-sm"/>{mfaEnabled && <><p className="text-xs">{t.stepUp}</p><input type="text" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={stepUpOtp} onChange={(e) => setStepUpOtp(e.target.value.replace(/\D/g,""))} placeholder="000000" className="w-full border border-[#DCD8CE] p-2.5 font-mono text-sm"/></>}<button className="bg-[#141413] text-white px-4 py-2 text-xs">{t.savePassword}</button></form>
            </div>
            <aside className="space-y-5">
              <div className="p-5 border border-[#E6E3DC]"><h2 className="font-medium inline-flex items-center gap-2"><Shield size={16}/>{t.mfa}</h2><p className="text-xs mt-2">{mfaEnabled?t.enabled:t.notEnabled}</p>{recoveryCodes.length>0 ? <div className="mt-3"><p className="text-xs">{t.saveRecovery}</p><code dir="ltr" className="grid grid-cols-2 gap-1 text-xs bg-[#F7F6F2] p-2 mt-2">{recoveryCodes.map((code)=><span key={code}>{code}</span>)}</code><button onClick={() => setRecoveryCodes([])} className="text-xs underline mt-2">{t.savedCodes}</button></div> : mfaSetup ? <div className="mt-3 space-y-3"><p className="text-xs">{t.qrInstruction}</p><img src={mfaSetup.qrDataUrl} alt="Authenticator enrollment QR code" className="w-44 h-44 border border-[#E6E3DC]"/><code dir="ltr" className="block text-xs break-all">{t.manualKey}: {mfaSetup.secret}</code><form onSubmit={confirmMfa} className="flex gap-2"><input required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={mfaCode} onChange={(e) => setMfaCode(e.target.value.replace(/\D/g,""))} placeholder="000000" className="w-28 border border-[#DCD8CE] p-2 font-mono"/><button className="px-3 bg-[#141413] text-white text-xs">{t.confirmMfa}</button></form></div> : <button onClick={() => mfaEnabled ? void disableMfa() : void setupMfa()} className="mt-3 text-xs underline">{mfaEnabled?t.disableMfa:t.enableMfa}</button>}</div>
              <div className="p-5 border border-[#E6E3DC]"><div className="flex justify-between gap-2"><h2 className="font-medium">{t.sessions}</h2><button onClick={() => void revokeOthers()} className="text-xs underline">{t.revokeOthers}</button></div><ul className="mt-3 divide-y">{sessions.map((s) => <li key={s.id} className="py-2 text-xs"><p className="truncate">{s.userAgent}</p><p dir="ltr" className="text-[#888]">{s.ipAddress} · {new Date(s.lastSeenAt).toLocaleString()}</p>{!s.isCurrent&&<button onClick={() => void revokeSession(s.id)} className="text-red-800 underline">{t.revoke}</button>}</li>)}</ul></div>
            </aside>
          </section>
        )}
      </main>
      <SiteFooter settings={settings}/><ShoppingBagDrawer settings={settings}/>
    </div>
  );
}
