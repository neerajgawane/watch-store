"use client";

import React, { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const urlError = searchParams.get("error");
  const nextPath = searchParams.get("next");

  const initialUrlError =
    urlError === "google_not_configured"
      ? "Google Sign-In is not configured yet. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in .env."
      : urlError === "google_auth_failed"
      ? "Google Sign-In failed. Please try again."
      : "";

  const [mode, setMode] = useState<"login" | "register" | "forgot">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [forgotEmail, setForgotEmail] = useState("");
  const [error, setError] = useState(initialUrlError);
  const [successMsg, setSuccessMsg] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccessMsg("");
    setLoading(true);

    try {
      if (mode === "forgot") {
        const res = await fetch("/api/auth/forgot-password", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: forgotEmail }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Could not send reset link.");
        } else {
          setSuccessMsg(data.message);
        }
        setLoading(false);
        return;
      }

      if (mode === "register") {
        const res = await fetch("/api/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, email, phone, password }),
        });
        const data = await res.json();

        if (!res.ok) {
          setError(data.error || "Registration failed.");
          setLoading(false);
          return;
        }

        setIdentifier(data.email || email);
        setPassword("");
        setMode("login");
        setSuccessMsg(
          "Account created! Please sign in with your email or mobile number."
        );
        setLoading(false);
        return;
      }

      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, password }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Authentication failed.");
        setLoading(false);
        return;
      }

      const safeNext =
        nextPath && nextPath.startsWith("/") && !nextPath.startsWith("//")
          ? nextPath
          : null;

      if (safeNext) {
        router.push(safeNext);
      } else if (data.user?.role === "ADMIN") {
        router.push("/admin");
      } else {
        router.push("/");
      }
      router.refresh();
    } catch {
      setError("Network error. Please try again.");
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-5 py-16 md:py-24">
      <div className="text-center mb-10">
        <p className="text-[11px] uppercase tracking-[0.24em] text-[#6E6A67]">
          Client Portal
        </p>
        <h1 className="font-serif-editorial text-3xl md:text-4xl mt-2">
          {mode === "login"
            ? "Sign In"
            : mode === "register"
            ? "Create Account"
            : "Reset Password"}
        </h1>
      </div>

      {mode !== "forgot" && (
        <>
          {/* Mode Switch */}
          <div className="grid grid-cols-2 border-b border-[#E8E6E3] mb-8 text-[11px] uppercase tracking-[0.18em]">
            <button
              type="button"
              onClick={() => {
                setMode("login");
                setError("");
              }}
              className={`pb-3 cursor-pointer ${
                mode === "login"
                  ? "border-b-2 border-[#19110B] font-medium text-[#19110B]"
                  : "text-[#6E6A67]"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("register");
                setError("");
                setSuccessMsg("");
              }}
              className={`pb-3 cursor-pointer ${
                mode === "register"
                  ? "border-b-2 border-[#19110B] font-medium text-[#19110B]"
                  : "text-[#6E6A67]"
              }`}
            >
              Create Account
            </button>
          </div>

          {/* Google Sign-In */}
          <a
            href="/api/auth/google"
            className="w-full py-3.5 px-4 border border-[#E8E6E3] hover:border-[#19110B] bg-white flex items-center justify-center gap-3 text-xs tracking-wide transition-colors mb-6"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            <span>Continue with Google</span>
          </a>

          <div className="relative flex items-center justify-center mb-6">
            <div className="border-t border-[#E8E6E3] w-full" />
            <span className="bg-white px-3 text-[10px] uppercase tracking-[0.2em] text-[#6E6A67]">
              or
            </span>
          </div>
        </>
      )}

      {successMsg && (
        <p className="mb-5 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 px-3.5 py-3">
          {successMsg}
        </p>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">
        {mode === "forgot" ? (
          <div>
            <label className="block text-[11px] uppercase tracking-[0.16em] text-[#6E6A67] mb-1.5">
              Registered Email Address
            </label>
            <input
              type="email"
              required
              value={forgotEmail}
              onChange={(e) => setForgotEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full px-3.5 py-3 border border-[#E8E6E3] focus:border-[#19110B] outline-none text-sm"
            />
          </div>
        ) : mode === "register" ? (
          <>
            <div>
              <label className="block text-[11px] uppercase tracking-[0.16em] text-[#6E6A67] mb-1.5">
                Full Name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Aarav Sharma"
                className="w-full px-3.5 py-3 border border-[#E8E6E3] focus:border-[#19110B] outline-none text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] uppercase tracking-[0.16em] text-[#6E6A67] mb-1.5">
                Email Address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full px-3.5 py-3 border border-[#E8E6E3] focus:border-[#19110B] outline-none text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] uppercase tracking-[0.16em] text-[#6E6A67] mb-1.5">
                Mobile Number
              </label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="9876543210"
                className="w-full px-3.5 py-3 border border-[#E8E6E3] focus:border-[#19110B] outline-none text-sm"
              />
            </div>
          </>
        ) : (
          <div>
            <label className="block text-[11px] uppercase tracking-[0.16em] text-[#6E6A67] mb-1.5">
              Email or Mobile Number
            </label>
            <input
              type="text"
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="you@example.com or 9876543210"
              className="w-full px-3.5 py-3 border border-[#E8E6E3] focus:border-[#19110B] outline-none text-sm"
            />
          </div>
        )}

        {mode !== "forgot" && (
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-[11px] uppercase tracking-[0.16em] text-[#6E6A67]">
                Password
              </label>
              {mode === "login" && (
                <button
                  type="button"
                  onClick={() => {
                    setMode("forgot");
                    setError("");
                    setSuccessMsg("");
                  }}
                  className="text-[11px] text-[#6E6A67] hover:text-[#19110B] underline cursor-pointer"
                >
                  Forgot Password?
                </button>
              )}
            </div>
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
        )}

        {error && (
          <p className="text-xs text-red-700 bg-red-50 border border-red-200 px-3 py-2.5">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full py-4 bg-[#19110B] text-white text-[11px] uppercase tracking-[0.2em] hover:bg-black transition-colors disabled:opacity-50 cursor-pointer"
        >
          {loading
            ? "Please wait..."
            : mode === "login"
            ? "Sign In"
            : mode === "register"
            ? "Create Account"
            : "Send Reset Link"}
        </button>

        {mode === "forgot" && (
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError("");
              setSuccessMsg("");
            }}
            className="w-full text-center text-xs text-[#6E6A67] hover:text-[#19110B] underline cursor-pointer"
          >
            Back to Sign In
          </button>
        )}
      </form>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-md mx-auto px-5 py-20 text-center text-sm text-[#6E6A67]">
          Loading...
        </div>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
