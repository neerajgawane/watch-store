"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

function ResetPasswordContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") || "";

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not reset password.");
      } else {
        setDone(true);
      }
    } finally {
      setLoading(false);
    }
  };

  if (!token) {
    return (
      <div className="max-w-md mx-auto px-5 py-20 text-center space-y-4">
        <h1 className="font-serif-editorial text-3xl">Invalid Reset Link</h1>
        <Link
          href="/login"
          className="inline-block px-6 py-3 bg-[#19110B] text-white text-xs uppercase tracking-[0.18em]"
        >
          Back to Sign In
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto px-5 py-16 md:py-24">
      <div className="text-center mb-8">
        <p className="text-[11px] uppercase tracking-[0.24em] text-[#6E6A67]">
          Account Recovery
        </p>
        <h1 className="font-serif-editorial text-3xl mt-2">Set New Password</h1>
      </div>

      {done ? (
        <div className="border border-[#E8E6E3] p-6 text-center space-y-4">
          <p className="text-sm text-emerald-800">
            Your password has been updated.
          </p>
          <Link
            href="/login"
            className="inline-block px-8 py-3.5 bg-[#19110B] text-white text-[11px] uppercase tracking-[0.2em]"
          >
            Sign In Now
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          <div>
            <label className="block text-[11px] uppercase tracking-[0.16em] text-[#6E6A67] mb-1.5">
              New Password
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              className="w-full px-3.5 py-3 border border-[#E8E6E3] focus:border-[#19110B] outline-none text-sm"
            />
          </div>
          <div>
            <label className="block text-[11px] uppercase tracking-[0.16em] text-[#6E6A67] mb-1.5">
              Confirm Password
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Re-enter new password"
              className="w-full px-3.5 py-3 border border-[#E8E6E3] focus:border-[#19110B] outline-none text-sm"
            />
          </div>
          {error && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 px-3 py-2.5">
              {error}
            </p>
          )}
          <button
            type="submit"
            disabled={loading}
            className="w-full py-4 bg-[#19110B] text-white text-[11px] uppercase tracking-[0.2em] cursor-pointer disabled:opacity-50"
          >
            {loading ? "Updating..." : "Update Password"}
          </button>
        </form>
      )}
    </div>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-md mx-auto px-5 py-20 text-center text-sm text-[#6E6A67]">
          Loading...
        </div>
      }
    >
      <ResetPasswordContent />
    </Suspense>
  );
}
