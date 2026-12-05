"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, KeyRound, Lock, Mail } from "lucide-react";
import AuthLayout from "@/components/auth/AuthLayout";
import Button from "@/components/ui/Button";
import { useCustomers } from "@/context/CustomerContext";
import { getAuth } from "@/services/apiClient";
import { authService } from "@/services/authService";

const STEP_COPY = {
  email: {
    title: "Forgot password",
    subtitle: "Enter your account email and we will send you a 6-digit reset code.",
  },
  code: {
    title: "Verify reset code",
    subtitle: "Enter the 6-digit code we sent to your email address.",
  },
  password: {
    title: "Create new password",
    subtitle: "Choose a strong password with at least 8 characters, including a letter and a number.",
  },
};

function validatePassword(password) {
  if (password.length < 8) {
    return "Password must be at least 8 characters.";
  }
  if (!/\d/.test(password) || !/[a-zA-Z]/.test(password)) {
    return "Password must contain at least 1 letter and 1 number.";
  }
  return "";
}

export default function ForgotPasswordPage() {
  const router = useRouter();
  const { showToast } = useCustomers();
  const [step, setStep] = useState("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (getAuth()?.accessToken) {
      router.replace("/dashboard");
    }
  }, [router]);

  const handleRequestCode = async (event) => {
    event.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setError("Email is required.");
      return;
    }

    setSubmitting(true);
    setError("");
    setInfo("");
    try {
      await authService.forgotPassword(trimmedEmail);
      setStep("code");
      setInfo(`A 6-digit verification code was sent to ${trimmedEmail}.`);
      showToast("Reset code sent", "Check your email for the 6-digit verification code.", "success");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendCode = async () => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail || submitting) return;

    setSubmitting(true);
    setError("");
    setInfo("");
    try {
      await authService.forgotPassword(trimmedEmail);
      setInfo(`A new verification code was sent to ${trimmedEmail}.`);
      showToast("Code resent", "Check your inbox for the latest verification code.", "success");
    } catch (resendError) {
      setError(resendError.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyCode = async (event) => {
    event.preventDefault();
    const trimmedCode = code.trim();
    if (!trimmedCode) {
      setError("Verification code is required.");
      return;
    }

    setSubmitting(true);
    setError("");
    setInfo("");
    try {
      await authService.verifyResetCode(email.trim(), trimmedCode);
      setStep("password");
      setInfo("Code verified. You can now set a new password.");
    } catch (verifyError) {
      setError(verifyError.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPassword = async (event) => {
    event.preventDefault();
    const validationError = validatePassword(newPassword);
    if (validationError) {
      setError(validationError);
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    setError("");
    setInfo("");
    try {
      await authService.resetPassword(email.trim(), newPassword);
      showToast("Password reset successful", "You can now log in with your new password.", "success");
      router.replace("/login");
    } catch (resetError) {
      setError(resetError.message);
    } finally {
      setSubmitting(false);
    }
  };

  const copy = STEP_COPY[step];

  return (
    <AuthLayout title={copy.title} subtitle={copy.subtitle}>
      <div className="flex items-center gap-2 text-xs font-semibold text-slate-400">
        <span className={step === "email" ? "text-indigo-600" : "text-emerald-600"}>1. Email</span>
        <span>→</span>
        <span
          className={
            step === "code"
              ? "text-indigo-600"
              : step === "password"
                ? "text-emerald-600"
                : ""
          }
        >
          2. Verify code
        </span>
        <span>→</span>
        <span className={step === "password" ? "text-indigo-600" : ""}>3. New password</span>
      </div>

      {info && (
        <p className="rounded-xl border border-indigo-100 bg-indigo-50/70 px-4 py-3 text-xs font-medium text-indigo-700">
          {info}
        </p>
      )}

      {step === "email" && (
        <form className="space-y-5" onSubmit={handleRequestCode}>
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">
              Email address
            </label>
            <div className="relative flex items-center">
              <span className="absolute left-3.5 text-slate-400">
                <Mail className="w-4 h-4" />
              </span>
              <input
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
                className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20 outline-none text-slate-900 text-sm transition-all bg-slate-50/50"
              />
            </div>
          </div>

          {error && <p className="text-sm text-rose-600">{error}</p>}

          <Button
            type="submit"
            size="md"
            disabled={submitting}
            className="w-full py-3.5 tracking-wide shadow-md hover:shadow-lg"
          >
            {submitting ? "Sending code..." : "Send reset code"}
          </Button>
        </form>
      )}

      {step === "code" && (
        <form className="space-y-5" onSubmit={handleVerifyCode}>
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
                Verification code
              </label>
              <button
                type="button"
                onClick={() => {
                  setStep("email");
                  setCode("");
                  setError("");
                  setInfo("");
                }}
                className="text-xs font-semibold text-indigo-600 hover:text-indigo-500"
              >
                Change email
              </button>
            </div>
            <div className="relative flex items-center">
              <span className="absolute left-3.5 text-slate-400">
                <KeyRound className="w-4 h-4" />
              </span>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                placeholder="Enter 6-digit code"
                value={code}
                onChange={(event) => setCode(event.target.value)}
                autoComplete="one-time-code"
                className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20 outline-none text-slate-900 text-sm tracking-widest transition-all bg-slate-50/50"
              />
            </div>
          </div>

          {error && <p className="text-sm text-rose-600">{error}</p>}

          <Button
            type="submit"
            size="md"
            disabled={submitting}
            className="w-full py-3.5 tracking-wide shadow-md hover:shadow-lg"
          >
            {submitting ? "Verifying..." : "Verify code"}
          </Button>

          <div className="text-center">
            <button
              type="button"
              disabled={submitting}
              onClick={handleResendCode}
              className="text-xs font-semibold text-indigo-600 hover:text-indigo-500 disabled:opacity-50"
            >
              Didn&apos;t receive a code? Resend
            </button>
          </div>
        </form>
      )}

      {step === "password" && (
        <form className="space-y-5" onSubmit={handleResetPassword}>
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">
              New password
            </label>
            <div className="relative flex items-center">
              <span className="absolute left-3.5 text-slate-400">
                <Lock className="w-4 h-4" />
              </span>
              <input
                type="password"
                placeholder="••••••••"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                autoComplete="new-password"
                className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20 outline-none text-slate-900 text-sm transition-all bg-slate-50/50"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">
              Confirm new password
            </label>
            <div className="relative flex items-center">
              <span className="absolute left-3.5 text-slate-400">
                <Lock className="w-4 h-4" />
              </span>
              <input
                type="password"
                placeholder="••••••••"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                autoComplete="new-password"
                className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-200 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-600/20 outline-none text-slate-900 text-sm transition-all bg-slate-50/50"
              />
            </div>
          </div>

          {error && <p className="text-sm text-rose-600">{error}</p>}

          <Button
            type="submit"
            size="md"
            disabled={submitting}
            className="w-full py-3.5 tracking-wide shadow-md hover:shadow-lg"
          >
            {submitting ? "Updating password..." : "Reset password"}
          </Button>
        </form>
      )}

      <div className="pt-2">
        <Link
          href="/login"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to log in
        </Link>
      </div>
    </AuthLayout>
  );
}
