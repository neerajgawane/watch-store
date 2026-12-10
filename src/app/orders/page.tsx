"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, LogOut } from "lucide-react";
import { formatINR } from "@/lib/format";
import { useCart } from "@/components/CartContext";

interface PaymentRecord {
  id: string;
  razorpayOrderId: string;
  razorpayPaymentId: string | null;
  amountPaise: number;
  status: string;
  method: string | null;
  createdAt: string;
  verifiedAt: string | null;
}

interface OrderRecord {
  id: string;
  orderNumber: string;
  status: string;
  totalPaise: number;
  courierName: string | null;
  trackingNumber: string | null;
  createdAt: string;
  shippingAddressSnapshot: {
    fullName: string;
    phone: string;
    line1: string;
    city: string;
    state: string;
    pincode: string;
  };
  items: Array<{
    id: string;
    watchNameSnapshot: string;
    watchImageSnapshot: string | null;
    unitPricePaise: number;
    quantity: number;
  }>;
  payments: PaymentRecord[];
}

function OrdersContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const successOrder = searchParams.get("success");
  const { setOwnerId } = useCart();

  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [unauthenticated, setUnauthenticated] = useState(false);

  useEffect(() => {
    fetch("/api/orders")
      .then((res) => {
        if (res.status === 401) {
          setUnauthenticated(true);
          return null;
        }
        return res.json();
      })
      .then((data) => {
        if (data?.orders) setOrders(data.orders);
      })
      .finally(() => setLoading(false));
  }, []);

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setOwnerId(null);
    router.push("/");
    router.refresh();
  };

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-5 py-20 text-center text-sm text-[#6E6A67]">
        Loading your order history...
      </div>
    );
  }

  if (unauthenticated) {
    return (
      <div className="max-w-md mx-auto px-5 py-20 text-center space-y-5">
        <h1 className="font-serif-editorial text-3xl">Your Orders</h1>
        <p className="text-sm text-[#6E6A67]">
          Sign in to view your acquisitions, shipping updates, and Razorpay
          payment receipts.
        </p>
        <Link
          href="/login"
          className="inline-block px-8 py-4 bg-[#19110B] text-white text-[11px] uppercase tracking-[0.2em]"
        >
          Sign In
        </Link>
      </div>
    );
  }

  const confirmedOrder = successOrder
    ? orders.find(
        (o) =>
          o.orderNumber === successOrder &&
          ["PAID", "PROCESSING", "SHIPPED", "DELIVERED"].includes(o.status)
      )
    : null;

  return (
    <div className="max-w-[1000px] mx-auto px-5 md:px-10 py-12">
      <div className="flex items-end justify-between border-b border-[#E8E6E3] pb-6 mb-8">
        <div>
          <p className="text-[11px] uppercase tracking-[0.22em] text-[#6E6A67]">
            Client History
          </p>
          <h1 className="font-serif-editorial text-3xl md:text-4xl mt-1">
            Orders &amp; Payments
          </h1>
        </div>

        <button
          onClick={handleLogout}
          className="flex items-center gap-1.5 text-[11px] uppercase tracking-[0.16em] text-[#6E6A67] hover:text-[#19110B] cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Sign Out</span>
        </button>
      </div>

      {confirmedOrder && (
        <div className="mb-8 p-5 bg-[#F6F5F3] border border-[#19110B] flex items-center gap-3">
          <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
          <div className="text-sm">
            <p className="font-medium">
              Thank you — Order {confirmedOrder.orderNumber} is confirmed.
            </p>
            <p className="text-xs text-[#6E6A67] mt-0.5">
              Your payment has been verified and recorded below.
            </p>
          </div>
        </div>
      )}

      {orders.length === 0 ? (
        <div className="py-16 text-center border border-[#E8E6E3] space-y-4">
          <p className="text-sm text-[#6E6A67]">
            You have not placed any orders yet.
          </p>
          <Link
            href="/"
            className="inline-block px-6 py-3 border border-[#19110B] text-[11px] uppercase tracking-[0.18em] hover:bg-[#19110B] hover:text-white transition-colors"
          >
            Browse Timepieces
          </Link>
        </div>
      ) : (
        <div className="space-y-8">
          {orders.map((order) => (
            <div
              key={order.id}
              className="border border-[#E8E6E3] bg-white p-6 space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#F0EEEB] pb-4">
                <div>
                  <p className="text-xs font-medium tracking-wider">
                    {order.orderNumber}
                  </p>
                  <p className="text-[11px] text-[#6E6A67] mt-0.5">
                    Placed on{" "}
                    {new Date(order.createdAt).toLocaleDateString("en-IN", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </p>
                </div>

                <div className="flex items-center gap-4">
                  <span className="px-3 py-1 bg-[#F6F5F3] text-[10px] uppercase tracking-[0.18em] font-medium">
                    {order.status}
                  </span>
                  <span className="text-sm font-medium">
                    {formatINR(order.totalPaise)}
                  </span>
                </div>
              </div>

              {/* Ordered Items */}
              <div className="space-y-3">
                {order.items.map((item) => (
                  <div key={item.id} className="flex items-center gap-4">
                    {item.watchImageSnapshot && (
                      <img
                        src={item.watchImageSnapshot}
                        alt={item.watchNameSnapshot}
                        className="w-12 h-14 object-cover bg-[#F6F5F3]"
                      />
                    )}
                    <div className="flex-1 text-sm">
                      <p>{item.watchNameSnapshot}</p>
                      <p className="text-xs text-[#6E6A67]">
                        Qty: {item.quantity} × {formatINR(item.unitPricePaise)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              {(order.courierName || order.trackingNumber) && (
                <div className="bg-[#F6F5F3] border border-[#E8E6E3] px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-2">
                  <span className="uppercase tracking-[0.14em] text-[10px] text-[#6E6A67] font-medium">
                    Shipment Tracking
                  </span>
                  <span className="text-[#19110B] font-medium">
                    {order.courierName ? `${order.courierName} · ` : ""}
                    {order.trackingNumber || ""}
                  </span>
                </div>
              )}

              {/* Payment History */}
              <div className="bg-[#FAFAF9] p-4 text-xs space-y-2">
                <p className="uppercase tracking-[0.16em] text-[10px] text-[#6E6A67] font-medium">
                  Payment Records
                </p>
                {order.payments.map((p) => (
                  <div
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-2 text-[11px]"
                  >
                    <span>
                      Status: <strong>{p.status}</strong>
                      {p.method ? ` · ${p.method.toUpperCase()}` : ""}
                    </span>
                    <span className="text-[#6E6A67]">
                      {p.razorpayPaymentId
                        ? `Payment ID: ${p.razorpayPaymentId}`
                        : `Order Ref: ${p.razorpayOrderId}`}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export default function OrdersPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-4xl mx-auto px-5 py-20 text-center text-sm text-[#6E6A67]">
          Loading your order history...
        </div>
      }
    >
      <OrdersContent />
    </Suspense>
  );
}
