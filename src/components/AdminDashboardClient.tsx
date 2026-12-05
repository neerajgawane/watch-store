"use client";

import React, { useEffect, useState } from "react";
import { Plus, Upload, Eye, EyeOff, RefreshCw } from "lucide-react";
import { formatINR } from "@/lib/format";

interface WatchItem {
  id: string;
  slug: string;
  name: string;
  referenceNo: string | null;
  collection: string;
  description: string;
  pricePaise: number;
  stock: number;
  movement: string;
  caseMaterial: string;
  dialSizeMm: number;
  strapType: string;
  images: string[];
  isActive: boolean;
}

interface AdminOrder {
  id: string;
  orderNumber: string;
  status: string;
  totalPaise: number;
  createdAt: string;
  user: { name: string; email: string; phone: string | null };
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
    unitPricePaise: number;
    quantity: number;
  }>;
  payments: Array<{
    id: string;
    razorpayOrderId: string;
    razorpayPaymentId: string | null;
    status: string;
    method: string | null;
    amountPaise: number;
    errorDescription: string | null;
    createdAt: string;
  }>;
}

interface AdminCustomer {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  loginProvider: string;
  role: string;
  createdAt: string;
  lastLoginAt: string | null;
  orders: Array<{ id: string; totalPaise: number; status: string }>;
  _count: { loginEvents: number; orders: number };
}

export function AdminDashboardClient({ adminName }: { adminName: string }) {
  const [tab, setTab] = useState<"watches" | "orders" | "customers">("watches");
  const [watches, setWatches] = useState<WatchItem[]>([]);
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [customers, setCustomers] = useState<AdminCustomer[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  // Add Watch Form State
  const [showAddForm, setShowAddForm] = useState(false);
  const [name, setName] = useState("");
  const [collection, setCollection] = useState("Men's");
  const [movement, setMovement] = useState("Quartz");
  const [caseMaterial, setCaseMaterial] = useState("Brushed 316L Steel");
  const [dialSizeMm, setDialSizeMm] = useState("40");
  const [strapType, setStrapType] = useState("Leather");
  const [priceRupees, setPriceRupees] = useState("");
  const [stock, setStock] = useState("3");
  const [description, setDescription] = useState("");
  const [imageUrlsText, setImageUrlsText] = useState("");
  const [uploadingImg, setUploadingImg] = useState(false);
  const [autoRemoveBg, setAutoRemoveBg] = useState(true);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [wRes, oRes, cRes] = await Promise.all([
        fetch("/api/watches?all=true").then((r) => r.json()),
        fetch("/api/orders?scope=admin").then((r) => r.json()),
        fetch("/api/admin/customers").then((r) => r.json()),
      ]);
      if (wRes.watches) setWatches(wRes.watches);
      if (oRes.orders) setOrders(oRes.orders);
      if (cRes.customers) setCustomers(cRes.customers);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImg(true);
    setMessage("");
    try {
      let uploadFile: File = file;

      if (autoRemoveBg) {
        try {
          setMessage("Removing background for studio look...");
          const { removeBackground } = await import("@imgly/background-removal");
          const resultBlob = await removeBackground(file);
          const baseName = file.name.replace(/\.[^.]+$/, "");
          uploadFile = new File([resultBlob], `${baseName}-studio.png`, {
            type: "image/png",
          });
        } catch {
          setMessage("Background removal skipped; uploading original photo...");
        }
      }

      const fd = new FormData();
      fd.append("file", uploadFile);
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) {
        setMessage(data.error || "Upload failed.");
      } else {
        setImageUrlsText((prev) => (prev ? `${prev}\n${data.url}` : data.url));
        setMessage(
          autoRemoveBg
            ? "Studio cutout uploaded to storage."
            : "Photo uploaded to storage."
        );
      }
    } finally {
      setUploadingImg(false);
    }
  };

  const handleCreateWatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage("");
    const images = imageUrlsText
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);

    const res = await fetch("/api/watches", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        collection,
        movement,
        caseMaterial,
        dialSizeMm: Number(dialSizeMm),
        strapType,
        priceRupees: Number(priceRupees),
        stock: Number(stock),
        description,
        images,
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      setMessage(data.error || "Failed to add watch.");
      return;
    }

    setName("");
    setPriceRupees("");
    setDescription("");
    setImageUrlsText("");
    setShowAddForm(false);
    setMessage(`Added "${data.watch.name}" to catalog.`);
    loadAll();
  };

  const updateWatchField = async (
    id: string,
    payload: Record<string, unknown>
  ) => {
    const res = await fetch(`/api/watches/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      loadAll();
    }
  };

  const updateOrderStatus = async (orderId: string, status: string) => {
    const res = await fetch(`/api/orders/${orderId}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      setMessage(`Order status updated to ${status}.`);
      loadAll();
    }
  };

  const totalRevenuePaise = orders
    .filter((o) => ["PAID", "PROCESSING", "SHIPPED", "DELIVERED"].includes(o.status))
    .reduce((sum, o) => sum + o.totalPaise, 0);

  return (
    <div className="max-w-[1320px] mx-auto px-5 md:px-10 py-10 space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E8E6E3] pb-6">
        <div>
          <p className="text-[11px] uppercase tracking-[0.22em] text-[#6E6A67]">
            Boutique Management · {adminName}
          </p>
          <h1 className="font-serif-editorial text-3xl md:text-4xl mt-1">
            Admin Console
          </h1>
        </div>

        <div className="flex items-center gap-6 text-xs">
          <div>
            <p className="text-[10px] uppercase tracking-[0.16em] text-[#6E6A67]">
              Verified Revenue
            </p>
            <p className="text-lg font-medium">{formatINR(totalRevenuePaise)}</p>
          </div>
          <div>
            <p className="text-[10px] uppercase tracking-[0.16em] text-[#6E6A67]">
              Total Orders
            </p>
            <p className="text-lg font-medium">{orders.length}</p>
          </div>
          <button
            onClick={loadAll}
            className="p-2 border border-[#E8E6E3] hover:border-[#19110B] cursor-pointer"
            title="Refresh data"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {message && (
        <div className="p-3.5 bg-[#F6F5F3] border border-[#19110B] text-xs">
          {message}
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-5 sm:gap-8 border-b border-[#E8E6E3] text-[11px] uppercase tracking-[0.18em] overflow-x-auto whitespace-nowrap">
        {(["watches", "orders", "customers"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`pb-3 cursor-pointer ${
              tab === t
                ? "border-b-2 border-[#19110B] font-medium text-[#19110B]"
                : "text-[#6E6A67]"
            }`}
          >
            {t} ({t === "watches" ? watches.length : t === "orders" ? orders.length : customers.length})
            {t === "orders" &&
              orders.filter((o) => o.status === "PAID" || o.status === "PROCESSING").length > 0 && (
                <span className="ml-2 px-1.5 py-0.5 rounded-full bg-amber-700 text-white text-[9px]">
                  {orders.filter((o) => o.status === "PAID" || o.status === "PROCESSING").length} New
                </span>
              )}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="text-sm text-[#6E6A67] py-10">Loading console data...</p>
      ) : null}

      {/* TAB 1: WATCHES */}
      {!loading && tab === "watches" && (
        <div className="space-y-6">
          <div className="flex justify-end">
            <button
              onClick={() => setShowAddForm(!showAddForm)}
              className="flex items-center gap-2 px-5 py-3 bg-[#19110B] text-white text-[11px] uppercase tracking-[0.18em] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{showAddForm ? "Close Form" : "Add New Watch"}</span>
            </button>
          </div>

          {showAddForm && (
            <form
              onSubmit={handleCreateWatch}
              className="border border-[#E8E6E3] bg-[#FAFAF9] p-6 space-y-5"
            >
              <h2 className="text-xs uppercase tracking-[0.2em] font-medium">
                New Timepiece
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.14em] text-[#6E6A67] mb-1">
                    Watch Name
                  </label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Tambour Automatique 40"
                    className="w-full px-3 py-2.5 bg-white border border-[#E8E6E3] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.14em] text-[#6E6A67] mb-1">
                    Price (INR ₹)
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    value={priceRupees}
                    onChange={(e) => setPriceRupees(e.target.value)}
                    placeholder="145000"
                    className="w-full px-3 py-2.5 bg-white border border-[#E8E6E3] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.14em] text-[#6E6A67] mb-1">
                    Stock Quantity
                  </label>
                  <input
                    type="number"
                    required
                    min="0"
                    value={stock}
                    onChange={(e) => setStock(e.target.value)}
                    className="w-full px-3 py-2.5 bg-white border border-[#E8E6E3] text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.14em] text-[#6E6A67] mb-1">
                    Watch Type / Movement
                  </label>
                  <select
                    value={movement}
                    onChange={(e) => setMovement(e.target.value)}
                    className="w-full px-3 py-2.5 bg-white border border-[#E8E6E3] text-sm"
                  >
                    <option value="Quartz">Quartz (Battery)</option>
                    <option value="Automatic">Automatic (Self-Winding)</option>
                    <option value="Manual Mechanical">Manual Mechanical (Hand-Wound)</option>
                    <option value="Chronograph">Chronograph (Stopwatch)</option>
                    <option value="Digital / Smartwatch">Digital / Smartwatch</option>
                    <option value="Not Specified">Skip / Not Specified</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.14em] text-[#6E6A67] mb-1">
                    Category
                  </label>
                  <select
                    value={collection}
                    onChange={(e) => setCollection(e.target.value)}
                    className="w-full px-3 py-2.5 bg-white border border-[#E8E6E3] text-sm"
                  >
                    <option value="Men's">Men&apos;s</option>
                    <option value="Women's">Women&apos;s</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.14em] text-[#6E6A67] mb-1">
                    Case Material
                  </label>
                  <input
                    value={caseMaterial}
                    onChange={(e) => setCaseMaterial(e.target.value)}
                    className="w-full px-3 py-2.5 bg-white border border-[#E8E6E3] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.14em] text-[#6E6A67] mb-1">
                    Dial Size (mm)
                  </label>
                  <input
                    type="number"
                    value={dialSizeMm}
                    onChange={(e) => setDialSizeMm(e.target.value)}
                    className="w-full px-3 py-2.5 bg-white border border-[#E8E6E3] text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] uppercase tracking-[0.14em] text-[#6E6A67] mb-1">
                  Description
                </label>
                <textarea
                  required
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe the dial, caliber, finish, and craftsmanship..."
                  className="w-full px-3 py-2.5 bg-white border border-[#E8E6E3] text-sm"
                />
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <label className="text-[11px] uppercase tracking-[0.14em] text-[#6E6A67]">
                    Image URLs (one per line) or Upload Photo
                  </label>
                  <div className="flex flex-wrap items-center gap-4">
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-[#6E6A67] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={autoRemoveBg}
                        onChange={(e) => setAutoRemoveBg(e.target.checked)}
                        className="accent-[#19110B]"
                      />
                      <span>Auto-remove background (Studio look)</span>
                    </label>
                    <label className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.14em] cursor-pointer underline">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploadingImg ? "Processing..." : "Upload File"}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleImageUpload}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
                <textarea
                  rows={2}
                  value={imageUrlsText}
                  onChange={(e) => setImageUrlsText(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3 py-2.5 bg-white border border-[#E8E6E3] text-xs font-mono"
                />
              </div>

              <button
                type="submit"
                className="px-8 py-3 bg-[#19110B] text-white text-[11px] uppercase tracking-[0.2em] cursor-pointer"
              >
                Publish Watch
              </button>
            </form>
          )}

          {/* Watches Table */}
          <div className="border border-[#E8E6E3] divide-y divide-[#E8E6E3]">
            {watches.map((w) => (
              <div
                key={w.id}
                className="p-4 flex flex-wrap items-center justify-between gap-4"
              >
                <div className="flex items-center gap-4 min-w-0 flex-1">
                  <img
                    src={w.images[0] || ""}
                    alt={w.name}
                    className="w-14 h-16 object-cover bg-[#F6F5F3] shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{w.name}</p>
                    <p className="text-xs text-[#6E6A67]">
                      {w.movement} · {w.dialSizeMm} mm
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4 text-xs">
                  <div>
                    <span className="text-[#6E6A67] mr-2">Price:</span>
                    <strong>{formatINR(w.pricePaise)}</strong>
                    <button
                      onClick={() => {
                        const next = prompt(
                          `New price in ₹ for ${w.name}:`,
                          String(w.pricePaise / 100)
                        );
                        if (next && Number(next) > 0) {
                          updateWatchField(w.id, { priceRupees: Number(next) });
                        }
                      }}
                      className="ml-2 underline text-[#6E6A67] hover:text-[#19110B] cursor-pointer"
                    >
                      Edit
                    </button>
                  </div>

                  <div>
                    <span className="text-[#6E6A67] mr-2">Stock:</span>
                    <strong>{w.stock}</strong>
                    <button
                      onClick={() => {
                        const next = prompt(
                          `Update stock for ${w.name}:`,
                          String(w.stock)
                        );
                        if (next !== null && Number(next) >= 0) {
                          updateWatchField(w.id, { stock: Number(next) });
                        }
                      }}
                      className="ml-2 underline text-[#6E6A67] hover:text-[#19110B] cursor-pointer"
                    >
                      Edit
                    </button>
                  </div>

                  <button
                    onClick={() =>
                      updateWatchField(w.id, { isActive: !w.isActive })
                    }
                    className={`flex items-center gap-1 px-3 py-1.5 border text-[10px] uppercase tracking-[0.16em] cursor-pointer ${
                      w.isActive
                        ? "border-[#19110B] text-[#19110B]"
                        : "border-[#C9C6C3] text-[#6E6A67]"
                    }`}
                  >
                    {w.isActive ? (
                      <>
                        <Eye className="w-3 h-3" /> Visible
                      </>
                    ) : (
                      <>
                        <EyeOff className="w-3 h-3" /> Hidden
                      </>
                    )}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: ORDERS & PAYMENT LEDGER */}
      {!loading && tab === "orders" && (
        <div className="space-y-4">
          {orders.length === 0 ? (
            <p className="text-sm text-[#6E6A67] py-10 text-center border border-[#E8E6E3]">
              No orders recorded yet.
            </p>
          ) : (
            orders.map((order) => (
              <div
                key={order.id}
                className="border border-[#E8E6E3] p-5 space-y-4 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#F0EEEB] pb-3">
                  <div>
                    <p className="text-sm font-medium">{order.orderNumber}</p>
                    <p className="text-[#6E6A67]">
                      {order.user.name} ({order.user.email}) ·{" "}
                      {order.shippingAddressSnapshot.phone}
                    </p>
                    <p className="text-[#6E6A67] mt-0.5">
                      Ship to: {order.shippingAddressSnapshot.line1},{" "}
                      {order.shippingAddressSnapshot.city},{" "}
                      {order.shippingAddressSnapshot.state} -{" "}
                      {order.shippingAddressSnapshot.pincode}
                    </p>
                  </div>

                  <div className="flex items-center gap-4">
                    <span className="text-base font-medium">
                      {formatINR(order.totalPaise)}
                    </span>
                    <select
                      value={order.status}
                      onChange={(e) =>
                        updateOrderStatus(order.id, e.target.value)
                      }
                      className="border border-[#19110B] px-3 py-1.5 text-[11px] uppercase tracking-[0.12em] bg-white cursor-pointer"
                    >
                      {[
                        "PENDING",
                        "PAID",
                        "PROCESSING",
                        "SHIPPED",
                        "DELIVERED",
                        "CANCELLED",
                        "FAILED",
                        "REFUNDED",
                      ].map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <p className="uppercase tracking-[0.14em] text-[10px] text-[#6E6A67] mb-1">
                    Items
                  </p>
                  {order.items.map((it) => (
                    <p key={it.id}>
                      {it.quantity} × {it.watchNameSnapshot} (
                      {formatINR(it.unitPricePaise)})
                    </p>
                  ))}
                </div>

                <div className="bg-[#FAFAF9] p-3 space-y-1">
                  <p className="uppercase tracking-[0.14em] text-[10px] text-[#6E6A67]">
                    Payment Attempts ({order.payments.length})
                  </p>
                  {order.payments.map((p) => (
                    <div
                      key={p.id}
                      className="flex flex-wrap justify-between gap-2 text-[11px]"
                    >
                      <span>
                        <strong>{p.status}</strong>{" "}
                        {p.method ? `(${p.method.toUpperCase()})` : ""} ·{" "}
                        {formatINR(p.amountPaise)}
                        {p.errorDescription ? ` — ${p.errorDescription}` : ""}
                      </span>
                      <span className="font-mono text-[#6E6A67]">
                        RZP Order: {p.razorpayOrderId}
                        {p.razorpayPaymentId
                          ? ` | Pay ID: ${p.razorpayPaymentId}`
                          : ""}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 3: CUSTOMERS */}
      {!loading && tab === "customers" && (
        <div className="border border-[#E8E6E3] divide-y divide-[#E8E6E3]">
          {customers.map((c) => {
            const spentPaise = c.orders
              .filter((o) =>
                ["PAID", "PROCESSING", "SHIPPED", "DELIVERED"].includes(o.status)
              )
              .reduce((s, o) => s + o.totalPaise, 0);

            return (
              <div
                key={c.id}
                className="p-4 flex flex-wrap items-center justify-between gap-4 text-xs"
              >
                <div>
                  <p className="text-sm font-medium">
                    {c.name}{" "}
                    {c.role === "ADMIN" && (
                      <span className="ml-1 px-2 py-0.5 bg-[#19110B] text-white text-[9px] uppercase tracking-widest">
                        Admin
                      </span>
                    )}
                  </p>
                  <p className="text-[#6E6A67]">
                    {c.email} {c.phone ? `· ${c.phone}` : ""}
                  </p>
                  <p className="text-[11px] text-[#6E6A67] mt-0.5">
                    Provider: {c.loginProvider} · Joined{" "}
                    {new Date(c.createdAt).toLocaleDateString("en-IN")} ·
                    Logins: {c._count.loginEvents}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-medium">{formatINR(spentPaise)} spent</p>
                  <p className="text-[#6E6A67]">{c._count.orders} orders</p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
