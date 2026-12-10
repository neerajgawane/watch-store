"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Lock, ShieldCheck } from "lucide-react";
import { useCart } from "@/components/CartContext";
import { formatINR } from "@/lib/format";

declare global {
  interface Window {
    Razorpay: new (options: Record<string, unknown>) => {
      open: () => void;
    };
  }
}

interface AuthUser {
  id: string;
  name: string;
  email: string;
  phone: string | null;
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
}

export default function CheckoutPage() {
  const router = useRouter();
  const { items, totalPaise, clearCart } = useCart();

  const [user, setUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [line1, setLine1] = useState("");
  const [line2, setLine2] = useState("");
  const [city, setCity] = useState("");
  const [state, setState] = useState("");
  const [pincode, setPincode] = useState("");
  const [saveAddress, setSaveAddress] = useState(true);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/auth/me?full=1")
      .then((r) => r.json())
      .then((d) => {
        if (d.user) {
          setUser(d.user);
          setFullName(d.user.name || "");
          setPhone(d.user.phone || "");
          if (d.user.addresses?.length > 0) {
            const addr = d.user.addresses[0];
            setFullName(addr.fullName);
            setPhone(addr.phone);
            setLine1(addr.line1);
            setLine2(addr.line2 || "");
            setCity(addr.city);
            setState(addr.state);
            setPincode(addr.pincode);
          }
        }
      })
      .finally(() => setAuthLoading(false));

    // Load Razorpay Checkout Script
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    document.body.appendChild(script);
    return () => {
      document.body.removeChild(script);
    };
  }, []);

  const handlePay = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);

    try {
      // 1. Create server-verified order + Razorpay Order
      const res = await fetch("/api/checkout/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: items.map((i) => ({ watchId: i.watchId, quantity: i.quantity })),
          shipping: { fullName, phone, line1, line2, city, state, pincode },
          saveAddress,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not initiate payment.");
        setSubmitting(false);
        return;
      }

      if (!window.Razorpay) {
        setError("Razorpay checkout failed to load. Please refresh and try again.");
        setSubmitting(false);
        return;
      }

      // 2. Open Razorpay Modal
      const rzp = new window.Razorpay({
        key: data.keyId,
        amount: data.amountPaise,
        currency: data.currency,
        name: process.env.NEXT_PUBLIC_STORE_NAME || "CHRONO ATELIER",
        description: `Order ${data.orderNumber}`,
        order_id: data.razorpayOrderId,
        prefill: {
          name: fullName,
          email: user?.email || "",
          contact: phone,
        },
        theme: { color: "#19110B" },
        handler: async (response: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          // 3. Verify HMAC signature on server
          try {
            const verifyRes = await fetch("/api/checkout/verify", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(response),
            });
            const verifyData = await verifyRes.json().catch(() => ({}));

            if (verifyRes.ok && verifyData.verified) {
              clearCart();
              router.push(`/orders?success=${verifyData.orderNumber}`);
            } else {
              setError(
                verifyData.error ||
                  "Payment verification is pending. Please check My Orders."
              );
              setSubmitting(false);
            }
          } catch {
            setError(
              "Network error while verifying payment. Please check My Orders before retrying."
            );
            setSubmitting(false);
          }
        },
        modal: {
          ondismiss: () => {
            setSubmitting(false);
          },
        },
      });

      rzp.open();
    } catch {
      setError("Network error while creating order.");
      setSubmitting(false);
    }
  };

  if (authLoading) {
    return (
      <div className="max-w-4xl mx-auto px-5 py-20 text-center text-sm text-[#6E6A67]">
        Loading checkout...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-md mx-auto px-5 py-20 text-center space-y-5">
        <h1 className="font-serif-editorial text-3xl">Sign In to Checkout</h1>
        <p className="text-sm text-[#6E6A67]">
          Please sign in or create an account so your order, warranty, and
          payment receipt are securely recorded.
        </p>
        <Link
          href="/login"
          className="inline-block px-8 py-4 bg-[#19110B] text-white text-[11px] uppercase tracking-[0.2em]"
        >
          Sign In / Register
        </Link>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="max-w-md mx-auto px-5 py-20 text-center space-y-5">
        <h1 className="font-serif-editorial text-3xl">Your Bag is Empty</h1>
        <Link
          href="/"
          className="inline-block px-8 py-4 border border-[#19110B] text-[11px] uppercase tracking-[0.2em] hover:bg-[#19110B] hover:text-white transition-colors"
        >
          Explore Watches
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-[1200px] mx-auto px-5 md:px-10 py-12">
      <div className="mb-10">
        <p className="text-[11px] uppercase tracking-[0.22em] text-[#6E6A67]">
          Secure Acquisition
        </p>
        <h1 className="font-serif-editorial text-3xl md:text-4xl mt-1">
          Checkout
        </h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
        {/* Shipping Form */}
        <form onSubmit={handlePay} className="lg:col-span-7 space-y-6">
          <h2 className="text-xs uppercase tracking-[0.2em] font-medium border-b border-[#E8E6E3] pb-3">
            Delivery Details
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] uppercase tracking-[0.14em] text-[#6E6A67] mb-1.5">
                Recipient Full Name
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full px-3.5 py-3 border border-[#E8E6E3] focus:border-[#19110B] outline-none text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] uppercase tracking-[0.14em] text-[#6E6A67] mb-1.5">
                Mobile Number
              </label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full px-3.5 py-3 border border-[#E8E6E3] focus:border-[#19110B] outline-none text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] uppercase tracking-[0.14em] text-[#6E6A67] mb-1.5">
              Address Line 1
            </label>
            <input
              type="text"
              required
              value={line1}
              onChange={(e) => setLine1(e.target.value)}
              placeholder="Flat / House No., Building, Street"
              className="w-full px-3.5 py-3 border border-[#E8E6E3] focus:border-[#19110B] outline-none text-sm"
            />
          </div>

          <div>
            <label className="block text-[11px] uppercase tracking-[0.14em] text-[#6E6A67] mb-1.5">
              Address Line 2 (Optional)
            </label>
            <input
              type="text"
              value={line2}
              onChange={(e) => setLine2(e.target.value)}
              placeholder="Landmark, Area"
              className="w-full px-3.5 py-3 border border-[#E8E6E3] focus:border-[#19110B] outline-none text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-[11px] uppercase tracking-[0.14em] text-[#6E6A67] mb-1.5">
                City
              </label>
              <input
                type="text"
                required
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full px-3.5 py-3 border border-[#E8E6E3] focus:border-[#19110B] outline-none text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] uppercase tracking-[0.14em] text-[#6E6A67] mb-1.5">
                State
              </label>
              <input
                type="text"
                required
                value={state}
                onChange={(e) => setState(e.target.value)}
                className="w-full px-3.5 py-3 border border-[#E8E6E3] focus:border-[#19110B] outline-none text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] uppercase tracking-[0.14em] text-[#6E6A67] mb-1.5">
                PIN Code
              </label>
              <input
                type="text"
                required
                pattern="[0-9]{6}"
                value={pincode}
                onChange={(e) => setPincode(e.target.value)}
                placeholder="400050"
                className="w-full px-3.5 py-3 border border-[#E8E6E3] focus:border-[#19110B] outline-none text-sm"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-[#6E6A67] cursor-pointer">
            <input
              type="checkbox"
              checked={saveAddress}
              onChange={(e) => setSaveAddress(e.target.checked)}
              className="accent-[#19110B]"
            />
            Save this address for future acquisitions
          </label>

          {error && (
            <div className="p-3.5 bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-4 bg-[#19110B] text-white text-[11px] uppercase tracking-[0.22em] hover:bg-black transition-colors disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>
              {submitting
                ? "Opening Razorpay..."
                : `Pay ${formatINR(totalPaise)} with Razorpay`}
            </span>
          </button>
        </form>

        {/* Order Summary */}
        <div className="lg:col-span-5">
          <div className="bg-[#FAFAF9] border border-[#E8E6E3] p-6 md:p-8 space-y-6">
            <h2 className="text-xs uppercase tracking-[0.2em] font-medium border-b border-[#E8E6E3] pb-3">
              Order Summary
            </h2>

            <div className="space-y-4">
              {items.map((item) => (
                <div key={item.watchId} className="flex items-center gap-4">
                  <div className="w-16 h-20 bg-[#F6F5F3] shrink-0 overflow-hidden">
                    <img
                      src={item.image}
                      alt={item.name}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-[#19110B] truncate">{item.name}</p>
                    <p className="text-xs text-[#6E6A67] mt-0.5">
                      Qty: {item.quantity}
                    </p>
                  </div>
                  <p className="text-sm text-[#19110B]">
                    {formatINR(item.pricePaise * item.quantity)}
                  </p>
                </div>
              ))}
            </div>

            <div className="border-t border-[#E8E6E3] pt-4 space-y-2 text-xs">
              <div className="flex justify-between text-[#6E6A67]">
                <span>Insured Express Shipping</span>
                <span>Complimentary</span>
              </div>
              <div className="flex justify-between text-base font-medium text-[#19110B] pt-2">
                <span>Total</span>
                <span>{formatINR(totalPaise)}</span>
              </div>
            </div>

            <div className="flex items-center gap-2 text-[11px] text-[#6E6A67] pt-2 border-t border-[#E8E6E3]">
              <ShieldCheck className="w-4 h-4 text-[#19110B] shrink-0" />
              <span>
                Supports UPI, Credit/Debit Cards, Netbanking &amp; Wallets via
                Razorpay.
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
