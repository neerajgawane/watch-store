"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogOut, Package, Shield, MapPin, Check, Trash2, KeyRound } from "lucide-react";
import { useCart } from "@/components/CartContext";

interface UserProfile {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: "CUSTOMER" | "ADMIN";
  loginProvider: string;
  createdAt: string;
  lastLoginAt: string | null;
  addresses: Array<{
    id: string;
    fullName: string;
    phone: string;
    line1: string;
    line2: string | null;
    city: string;
    state: string;
    pincode: string;
  }>;
  _count: { orders: number };
}

export default function ProfilePage() {
  const router = useRouter();
  const { setOwnerId } = useCart();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState("");
  const [error, setError] = useState("");

  // Change Password
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [pwdMsg, setPwdMsg] = useState("");
  const [pwdErr, setPwdErr] = useState("");
  const [savingPwd, setSavingPwd] = useState(false);

  useEffect(() => {
    fetch("/api/auth/me?full=1")
      .then((r) => r.json())
      .then((d) => {
        if (d.user) {
          setUser(d.user);
          setName(d.user.name || "");
          setPhone(d.user.phone || "");
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg("");
    setError("");
    try {
      const res = await fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, phone }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not update profile.");
      } else {
        setUser((prev) => (prev ? { ...prev, ...data.user } : prev));
        setSavedMsg("Profile updated.");
        router.refresh();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdMsg("");
    setPwdErr("");
    setSavingPwd(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json();
      if (!res.ok) {
        setPwdErr(data.error || "Could not update password.");
      } else {
        setPwdMsg("Password updated.");
        setCurrentPassword("");
        setNewPassword("");
      }
    } finally {
      setSavingPwd(false);
    }
  };

  const handleDeleteAddress = async (addrId: string) => {
    const res = await fetch(`/api/addresses/${addrId}`, { method: "DELETE" });
    if (res.ok) {
      setUser((prev) =>
        prev
          ? { ...prev, addresses: prev.addresses.filter((a) => a.id !== addrId) }
          : prev
      );
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setOwnerId(null);
    router.push("/");
    router.refresh();
  };

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto px-5 py-20 text-center text-sm text-[#6E6A67]">
        Loading your profile...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-md mx-auto px-5 py-20 text-center space-y-5">
        <h1 className="font-serif-editorial text-3xl">Your Account</h1>
        <p className="text-sm text-[#6E6A67]">
          Sign in to view your profile, saved addresses, and order history.
        </p>
        <Link
          href="/login?next=/profile"
          className="inline-block px-8 py-4 bg-[#19110B] text-white text-[11px] uppercase tracking-[0.2em]"
        >
          Sign In / Register
        </Link>
      </div>
    );
  }

  const initials = user.name
    .split(" ")
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="max-w-[1000px] mx-auto px-5 md:px-10 py-12 space-y-10">
      {/* Profile Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E8E6E3] pb-6">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-full bg-[#19110B] text-white flex items-center justify-center text-lg font-medium tracking-wider">
            {initials}
          </div>
          <div>
            <p className="text-[11px] uppercase tracking-[0.22em] text-[#6E6A67]">
              {user.role === "ADMIN" ? "Boutique Administrator" : "Client Profile"}
            </p>
            <h1 className="font-serif-editorial text-3xl mt-0.5">{user.name}</h1>
          </div>
        </div>

        <button
          onClick={handleLogout}
          className="flex items-center gap-2 px-5 py-2.5 border border-[#E8E6E3] hover:border-[#19110B] text-[11px] uppercase tracking-[0.16em] cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>

      {/* Quick Navigation Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Link
          href="/orders"
          className="border border-[#E8E6E3] hover:border-[#19110B] p-5 flex items-center justify-between transition-colors"
        >
          <div className="flex items-center gap-3">
            <Package className="w-5 h-5 stroke-[1.5]" />
            <div>
              <p className="text-sm font-medium">Orders &amp; Payment History</p>
              <p className="text-xs text-[#6E6A67]">
                {user._count.orders} order{user._count.orders === 1 ? "" : "s"} placed
              </p>
            </div>
          </div>
          <span className="text-xs text-[#6E6A67]">View →</span>
        </Link>

        {user.role === "ADMIN" && (
          <Link
            href="/admin"
            className="border border-[#19110B] bg-[#FAFAF9] p-5 flex items-center justify-between"
          >
            <div className="flex items-center gap-3">
              <Shield className="w-5 h-5 stroke-[1.5]" />
              <div>
                <p className="text-sm font-medium">Admin Console</p>
                <p className="text-xs text-[#6E6A67]">
                  Manage watches, prices &amp; orders
                </p>
              </div>
            </div>
            <span className="text-xs font-medium">Open →</span>
          </Link>
        )}
      </div>

      {/* Personal Info & Security */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-7 space-y-10">
          <form onSubmit={handleSave} className="space-y-5">
            <h2 className="text-xs uppercase tracking-[0.2em] font-medium border-b border-[#E8E6E3] pb-3">
              Personal Details
            </h2>

            <div>
              <label className="block text-[11px] uppercase tracking-[0.16em] text-[#6E6A67] mb-1.5">
                Full Name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3.5 py-3 border border-[#E8E6E3] focus:border-[#19110B] outline-none text-sm"
              />
            </div>

            <div>
              <label className="block text-[11px] uppercase tracking-[0.16em] text-[#6E6A67] mb-1.5">
                Email Address
              </label>
              <input
                type="email"
                disabled
                value={user.email}
                className="w-full px-3.5 py-3 border border-[#E8E6E3] bg-[#F6F5F3] text-[#6E6A67] text-sm cursor-not-allowed"
              />
            </div>

            <div>
              <label className="block text-[11px] uppercase tracking-[0.16em] text-[#6E6A67] mb-1.5">
                Mobile Number
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="9876543210"
                className="w-full px-3.5 py-3 border border-[#E8E6E3] focus:border-[#19110B] outline-none text-sm"
              />
            </div>

            {error && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 px-3 py-2">
                {error}
              </p>
            )}
            {savedMsg && (
              <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-2 flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5" /> {savedMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={saving}
              className="px-8 py-3.5 bg-[#19110B] text-white text-[11px] uppercase tracking-[0.2em] hover:bg-black transition-colors disabled:opacity-50 cursor-pointer"
            >
              {saving ? "Saving..." : "Save Changes"}
            </button>
          </form>

          {/* Change Password */}
          <form onSubmit={handleChangePassword} className="space-y-4">
            <h2 className="text-xs uppercase tracking-[0.2em] font-medium border-b border-[#E8E6E3] pb-3 flex items-center gap-2">
              <KeyRound className="w-3.5 h-3.5" /> Change Password
            </h2>
            {user.loginProvider !== "google" && (
              <div>
                <label className="block text-[11px] uppercase tracking-[0.16em] text-[#6E6A67] mb-1.5">
                  Current Password
                </label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full px-3.5 py-3 border border-[#E8E6E3] focus:border-[#19110B] outline-none text-sm"
                />
              </div>
            )}
            <div>
              <label className="block text-[11px] uppercase tracking-[0.16em] text-[#6E6A67] mb-1.5">
                New Password (min 8 characters)
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3.5 py-3 border border-[#E8E6E3] focus:border-[#19110B] outline-none text-sm"
              />
            </div>
            {pwdErr && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 px-3 py-2">
                {pwdErr}
              </p>
            )}
            {pwdMsg && (
              <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-2 flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5" /> {pwdMsg}
              </p>
            )}
            <button
              type="submit"
              disabled={savingPwd}
              className="px-8 py-3 border border-[#19110B] text-[11px] uppercase tracking-[0.18em] hover:bg-[#19110B] hover:text-white transition-colors cursor-pointer disabled:opacity-50"
            >
              {savingPwd ? "Updating..." : "Update Password"}
            </button>
          </form>
        </div>

        {/* Account Metadata & Addresses */}
        <div className="lg:col-span-5 space-y-6">
          <div className="border border-[#E8E6E3] bg-[#FAFAF9] p-5 space-y-3 text-xs">
            <h2 className="uppercase tracking-[0.18em] font-medium border-b border-[#E8E6E3] pb-2">
              Account Security
            </h2>
            <div className="flex justify-between">
              <span className="text-[#6E6A67]">Login Method</span>
              <span className="capitalize">{user.loginProvider}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#6E6A67]">Member Since</span>
              <span>
                {new Date(user.createdAt).toLocaleDateString("en-IN", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })}
              </span>
            </div>
            {user.lastLoginAt && (
              <div className="flex justify-between">
                <span className="text-[#6E6A67]">Last Sign-In</span>
                <span>
                  {new Date(user.lastLoginAt).toLocaleDateString("en-IN", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}
                </span>
              </div>
            )}
          </div>

          <div className="border border-[#E8E6E3] p-5 space-y-3 text-xs">
            <h2 className="uppercase tracking-[0.18em] font-medium border-b border-[#E8E6E3] pb-2 flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5" /> Saved Addresses
            </h2>
            {user.addresses.length === 0 ? (
              <p className="text-[#6E6A67]">
                No saved addresses yet. Addresses are saved during checkout.
              </p>
            ) : (
              <div className="space-y-3">
                {user.addresses.map((addr) => (
                  <div
                    key={addr.id}
                    className="border-b border-[#F0EEEB] pb-2 last:border-0 flex items-start justify-between gap-2"
                  >
                    <div>
                      <p className="font-medium">{addr.fullName}</p>
                      <p className="text-[#6E6A67]">
                        {addr.line1}
                        {addr.line2 ? `, ${addr.line2}` : ""}, {addr.city},{" "}
                        {addr.state} - {addr.pincode}
                      </p>
                      <p className="text-[#6E6A67]">{addr.phone}</p>
                    </div>
                    <button
                      onClick={() => handleDeleteAddress(addr.id)}
                      className="text-[#6E6A67] hover:text-red-600 p-1 cursor-pointer"
                      title="Delete address"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
