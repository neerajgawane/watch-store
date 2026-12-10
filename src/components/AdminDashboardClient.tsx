"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Plus,
  Upload,
  Eye,
  EyeOff,
  RefreshCw,
  ExternalLink,
  Pencil,
  Trash2,
  ArrowUp,
  ArrowDown,
  X,
} from "lucide-react";
import { formatINR } from "@/lib/format";

interface CategoryItem {
  id: string;
  slug: string;
  name: string;
  displayOrder: number;
  isActive: boolean;
}

interface BrandItem {
  id: string;
  slug: string;
  name: string;
  coverImage: string | null;
  displayOrder: number;
  isActive: boolean;
}

interface WatchItem {
  id: string;
  slug: string;
  name: string;
  brand: string;
  referenceNo: string | null;
  collection: string;
  description: string;
  pricePaise: number;
  stock: number;
  movement: string;
  caseMaterial: string;
  dialSizeMm: number;
  strapType: string;
  waterResist: string;
  images: string[];
  displayOrder: number;
  isActive: boolean;
  isFeatured: boolean;
}

interface AdminOrder {
  id: string;
  orderNumber: string;
  status: string;
  totalPaise: number;
  courierName: string | null;
  trackingNumber: string | null;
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
  const [tab, setTab] = useState<"watches" | "categories" | "brands" | "orders" | "customers">("watches");
  const [watches, setWatches] = useState<WatchItem[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [brands, setBrands] = useState<BrandItem[]>([]);
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [customers, setCustomers] = useState<AdminCustomer[]>([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  // Category Management State
  const [newCategoryName, setNewCategoryName] = useState("");

  // Brand Management State
  const [newBrandName, setNewBrandName] = useState("");
  const [newBrandCover, setNewBrandCover] = useState("");
  const [editingBrand, setEditingBrand] = useState<BrandItem | null>(null);
  const [editBrandName, setEditBrandName] = useState("");
  const [editBrandCover, setEditBrandCover] = useState("");

  // Add Watch Form State
  const [showAddForm, setShowAddForm] = useState(false);
  const [name, setName] = useState("");
  const [brand, setBrand] = useState("Fossil");
  const [collection, setCollection] = useState("Men's Watch");
  const [movement, setMovement] = useState("Quartz");
  const [caseMaterial, setCaseMaterial] = useState("Brushed 316L Steel");
  const [dialSizeMm, setDialSizeMm] = useState("40");
  const [strapType, setStrapType] = useState("Leather");
  const [waterResist, setWaterResist] = useState("50m");
  const [referenceNo, setReferenceNo] = useState("");
  const [isFeatured, setIsFeatured] = useState(false);
  const [priceRupees, setPriceRupees] = useState("");
  const [stock, setStock] = useState("3");
  const [description, setDescription] = useState("");
  const [imageUrlsText, setImageUrlsText] = useState("");
  const [uploadingImg, setUploadingImg] = useState(false);

  // Full Edit Watch Modal State
  const [editingWatch, setEditingWatch] = useState<WatchItem | null>(null);
  const [editName, setEditName] = useState("");
  const [editBrand, setEditBrand] = useState("");
  const [editPriceRupees, setEditPriceRupees] = useState("");
  const [editStock, setEditStock] = useState("");
  const [editCollection, setEditCollection] = useState("Men's Watch");
  const [editMovement, setEditMovement] = useState("Quartz");
  const [editCaseMaterial, setEditCaseMaterial] = useState("");
  const [editDialSizeMm, setEditDialSizeMm] = useState("");
  const [editStrapType, setEditStrapType] = useState("");
  const [editWaterResist, setEditWaterResist] = useState("50m");
  const [editReferenceNo, setEditReferenceNo] = useState("");
  const [editIsFeatured, setEditIsFeatured] = useState(false);
  const [editDescription, setEditDescription] = useState("");
  const [editImagesText, setEditImagesText] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const fetchAllData = useCallback(async () => {
    const [wRes, catRes, bRes, oRes, cRes] = await Promise.all([
      fetch("/api/watches?all=true").then((r) => r.json()),
      fetch("/api/categories?all=true").then((r) => r.json()),
      fetch("/api/brands?all=true").then((r) => r.json()),
      fetch("/api/orders?scope=admin").then((r) => r.json()),
      fetch("/api/admin/customers").then((r) => r.json()),
    ]);
    return { wRes, catRes, bRes, oRes, cRes };
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const { wRes, catRes, bRes, oRes, cRes } = await fetchAllData();
      if (wRes.watches) setWatches(wRes.watches);
      if (catRes.categories) {
        setCategories(catRes.categories);
      }
      if (bRes.brands) {
        setBrands(bRes.brands);
      }
      if (oRes.orders) setOrders(oRes.orders);
      if (cRes.customers) setCustomers(cRes.customers);
    } finally {
      setLoading(false);
    }
  }, [fetchAllData]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { wRes, catRes, bRes, oRes, cRes } = await fetchAllData();
        if (!active) return;
        if (wRes.watches) setWatches(wRes.watches);
        if (catRes.categories) setCategories(catRes.categories);
        if (bRes.brands) setBrands(bRes.brands);
        if (oRes.orders) setOrders(oRes.orders);
        if (cRes.customers) setCustomers(cRes.customers);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [fetchAllData]);

  const handleImageUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: "create" | "edit" | "newBrand" | "editBrand"
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImg(true);
    setMessage("");
    try {
      if (file.size > 10 * 1024 * 1024) {
        setMessage("Image must be smaller than 10 MB.");
        return;
      }

      let uploadedUrl: string | null = null;

      // Prefer signed URL direct-to-Supabase upload (bypasses Vercel 4.5MB limit)
      const signRes = await fetch(
        `/api/upload?contentType=${encodeURIComponent(file.type || "image/jpeg")}`
      );
      if (signRes.ok) {
        const signData = await signRes.json();
        const putRes = await fetch(signData.signedUrl, {
          method: "PUT",
          headers: { "Content-Type": file.type || "image/jpeg" },
          body: file,
        });
        if (putRes.ok) {
          uploadedUrl = signData.publicUrl;
        }
      }

      if (!uploadedUrl) {
        const fd = new FormData();
        fd.append("file", file);
        const res = await fetch("/api/upload", { method: "POST", body: fd });
        let data: { url?: string; error?: string } = {};
        try {
          data = await res.json();
        } catch {
          setMessage(
            res.status === 413
              ? "Image too large (over 4.5 MB). Please compress or configure Supabase Storage."
              : `Upload failed (HTTP ${res.status}).`
          );
          return;
        }
        if (!res.ok || !data.url) {
          setMessage(data.error || "Upload failed.");
          return;
        }
        uploadedUrl = data.url;
      }

      if (target === "create") {
        setImageUrlsText((prev) => (prev ? `${prev}\n${uploadedUrl}` : uploadedUrl!));
      } else if (target === "edit") {
        setEditImagesText((prev) => (prev ? `${prev}\n${uploadedUrl}` : uploadedUrl!));
      } else if (target === "newBrand") {
        setNewBrandCover(uploadedUrl);
      } else if (target === "editBrand") {
        setEditBrandCover(uploadedUrl);
      }
      setMessage("Photo uploaded to storage.");
    } catch {
      setMessage("Upload failed due to a network error.");
    } finally {
      setUploadingImg(false);
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage("");
    const res = await fetch("/api/categories", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newCategoryName }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMessage(data.error || "Failed to create category.");
      return;
    }
    setNewCategoryName("");
    setCollection(data.category.name);
    setMessage(`Category "${data.category.name}" created!`);
    loadAll();
  };

  const moveCategoryOrder = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= categories.length) return;
    const reordered = [...categories];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIdx, 0, moved);
    await Promise.all(
      reordered.map((cat, i) =>
        fetch(`/api/categories/${cat.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ displayOrder: i + 1 }),
        })
      )
    );
    loadAll();
  };

  const handleRenameCategory = async (c: CategoryItem) => {
    const next = prompt(`Rename category "${c.name}" to:`, c.name);
    if (!next || next.trim() === c.name) return;
    const res = await fetch(`/api/categories/${c.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: next.trim() }),
    });
    const data = await res.json();
    if (res.ok) {
      setMessage(`Renamed "${c.name}" to "${next.trim()}".`);
      loadAll();
    } else {
      setMessage(data.error || "Could not rename category.");
    }
  };

  const handleDeleteCategory = async (c: CategoryItem) => {
    if (!confirm(`Delete category "${c.name}"?`)) return;
    const res = await fetch(`/api/categories/${c.id}`, { method: "DELETE" });
    const data = await res.json();
    if (res.ok) {
      setMessage(`Deleted category "${c.name}".`);
      loadAll();
    } else {
      setMessage(data.error || "Could not delete category.");
    }
  };

  const handleCreateBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage("");
    const res = await fetch("/api/brands", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: newBrandName, coverImage: newBrandCover }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMessage(data.error || "Failed to create brand.");
      return;
    }
    setNewBrandName("");
    setNewBrandCover("");
    setBrand(data.brand.name);
    setMessage(`Brand "${data.brand.name}" created! You can now add watches under it.`);
    loadAll();
  };

  const handleSaveBrandEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBrand) return;
    const res = await fetch(`/api/brands/${editingBrand.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: editBrandName, coverImage: editBrandCover }),
    });
    const data = await res.json();
    if (res.ok) {
      setMessage(`Updated brand "${editBrandName}".`);
      setEditingBrand(null);
      loadAll();
    } else {
      setMessage(data.error || "Could not update brand.");
    }
  };

  const handleDeleteBrand = async (b: BrandItem) => {
    if (!confirm(`Delete brand "${b.name}"?`)) return;
    const res = await fetch(`/api/brands/${b.id}`, { method: "DELETE" });
    const data = await res.json();
    if (res.ok) {
      setMessage(`Deleted brand "${b.name}".`);
      loadAll();
    } else {
      setMessage(data.error || "Could not delete brand.");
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
        brand,
        referenceNo: referenceNo || null,
        collection,
        movement,
        caseMaterial,
        dialSizeMm: Number(dialSizeMm),
        strapType,
        waterResist,
        isFeatured,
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
    setReferenceNo("");
    setIsFeatured(false);
    setPriceRupees("");
    setDescription("");
    setImageUrlsText("");
    setShowAddForm(false);
    setMessage(`Added "${data.watch.name}" to catalog.`);
    loadAll();
  };

  const openEditModal = (w: WatchItem) => {
    setEditingWatch(w);
    setEditName(w.name);
    setEditBrand(w.brand || "");
    setEditReferenceNo(w.referenceNo || "");
    setEditPriceRupees(String(w.pricePaise / 100));
    setEditStock(String(w.stock));
    setEditCollection(w.collection);
    setEditMovement(w.movement);
    setEditCaseMaterial(w.caseMaterial);
    setEditDialSizeMm(String(w.dialSizeMm));
    setEditStrapType(w.strapType);
    setEditWaterResist(w.waterResist || "50m");
    setEditIsFeatured(Boolean(w.isFeatured));
    setEditDescription(w.description);
    setEditImagesText(w.images.join("\n"));
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingWatch) return;

    const parsedPrice = Number(editPriceRupees);
    const parsedStock = Number(editStock);
    const parsedDial = Number(editDialSizeMm);

    if (!editName.trim() || !editDescription.trim()) {
      setMessage("Name and description cannot be empty.");
      return;
    }
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
      setMessage("Enter a valid positive price.");
      return;
    }
    if (editStock.trim() === "" || !Number.isInteger(parsedStock) || parsedStock < 0) {
      setMessage("Enter a valid non-negative integer for stock.");
      return;
    }
    if (editDialSizeMm.trim() === "" || !Number.isFinite(parsedDial) || parsedDial <= 0) {
      setMessage("Enter a valid positive dial size.");
      return;
    }

    setSavingEdit(true);
    setMessage("");
    try {
      const images = editImagesText
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);

      if (images.length === 0) {
        setMessage("At least one image URL is required.");
        setSavingEdit(false);
        return;
      }

      const res = await fetch(`/api/watches/${editingWatch.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editName.trim(),
          brand: editBrand,
          referenceNo: editReferenceNo.trim() || null,
          priceRupees: parsedPrice,
          stock: parsedStock,
          collection: editCollection,
          movement: editMovement,
          caseMaterial: editCaseMaterial,
          dialSizeMm: parsedDial,
          strapType: editStrapType,
          waterResist: editWaterResist,
          isFeatured: editIsFeatured,
          description: editDescription.trim(),
          images,
        }),
      });
      if (res.ok) {
        setMessage(`Updated "${editName}".`);
        setEditingWatch(null);
        loadAll();
      } else {
        const d = await res.json();
        setMessage(d.error || "Failed to update watch.");
      }
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteWatch = async (w: WatchItem) => {
    if (!confirm(`Delete "${w.name}"? (Watches with past orders will be safely archived.)`)) {
      return;
    }
    const res = await fetch(`/api/watches/${w.id}`, { method: "DELETE" });
    if (res.ok) {
      const data = await res.json();
      setMessage(
        data.archived
          ? `Archived "${w.name}" (preserved for historical orders).`
          : `Deleted "${w.name}".`
      );
      loadAll();
    }
  };

  const moveWatchOrder = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= watches.length) return;

    const reordered = [...watches];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIdx, 0, moved);

    await Promise.all(
      reordered.map((w, i) =>
        fetch(`/api/watches/${w.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ displayOrder: i + 1 }),
        })
      )
    );

    setMessage(`Moved "${moved.name}" to position #${targetIdx + 1}.`);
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

  const updateOrderStatus = async (
    order: AdminOrder,
    status: string
  ) => {
    let courierName: string | undefined;
    let trackingNumber: string | undefined;

    if (status === "SHIPPED") {
      const c = prompt("Courier Name (e.g. BlueDart, Delhivery):", order.courierName || "");
      const t = prompt("Tracking Number (optional):", order.trackingNumber || "");
      if (c !== null) courierName = c;
      if (t !== null) trackingNumber = t;
    }

    const res = await fetch(`/api/orders/${order.id}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, courierName, trackingNumber }),
    });
    if (res.ok) {
      setMessage(`Order ${order.orderNumber} updated to ${status}.`);
      loadAll();
    }
  };

  const totalRevenuePaise = orders
    .filter((o) => ["PAID", "PROCESSING", "SHIPPED", "DELIVERED"].includes(o.status))
    .reduce((sum, o) => sum + o.totalPaise, 0);

  return (
    <div className="max-w-[1320px] mx-auto px-4 sm:px-6 md:px-10 py-8 sm:py-10 space-y-8">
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

        <div className="flex flex-wrap items-center gap-4 sm:gap-6 text-xs">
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
          <Link
            href="/"
            className="flex items-center gap-1.5 px-3.5 py-2 border border-[#19110B] text-[11px] uppercase tracking-[0.14em] hover:bg-[#19110B] hover:text-white transition-colors"
          >
            <span>View Store</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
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
        {(["watches", "categories", "brands", "orders", "customers"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`pb-3 cursor-pointer ${
              tab === t
                ? "border-b-2 border-[#19110B] font-medium text-[#19110B]"
                : "text-[#6E6A67]"
            }`}
          >
            {t} (
            {t === "watches"
              ? watches.length
              : t === "categories"
              ? categories.length
              : t === "brands"
              ? brands.length
              : t === "orders"
              ? orders.length
              : customers.length}
            )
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
          <div className="flex items-center justify-between gap-4">
            <p className="text-xs text-[#6E6A67]">
              Use ↑ / ↓ arrows to set the exact storefront display order.
            </p>
            <button
              onClick={() => setShowAddForm(!showAddForm)}
              className="flex items-center gap-2 px-5 py-3 bg-[#19110B] text-white text-[11px] uppercase tracking-[0.18em] cursor-pointer shrink-0"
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

              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] uppercase tracking-[0.14em] text-[#6E6A67]">
                      Brand
                    </label>
                    <button
                      type="button"
                      onClick={() => setTab("brands")}
                      className="text-[10px] underline text-[#19110B] cursor-pointer"
                    >
                      + New Brand
                    </button>
                  </div>
                  <select
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    className="w-full px-3 py-2.5 bg-white border border-[#E8E6E3] text-sm"
                  >
                    {brands.map((b) => (
                      <option key={b.id} value={b.name}>
                        {b.name}
                      </option>
                    ))}
                    {brands.length === 0 && <option value="RS Signature">RS Signature</option>}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.14em] text-[#6E6A67] mb-1">
                    Watch Name
                  </label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Aurelia Automatic 40"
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
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] uppercase tracking-[0.14em] text-[#6E6A67]">
                      Category
                    </label>
                    <button
                      type="button"
                      onClick={() => setTab("categories")}
                      className="text-[10px] underline text-[#19110B] cursor-pointer"
                    >
                      + New Category
                    </button>
                  </div>
                  <select
                    value={collection}
                    onChange={(e) => setCollection(e.target.value)}
                    className="w-full px-3 py-2.5 bg-white border border-[#E8E6E3] text-sm"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                    {categories.length === 0 && (
                      <>
                        <option value="Men's Watch">Men&apos;s Watch</option>
                        <option value="Women's Watch">Women&apos;s Watch</option>
                        <option value="Couple Watches">Couple Watches</option>
                      </>
                    )}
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
                    required
                    min="1"
                    value={dialSizeMm}
                    onChange={(e) => setDialSizeMm(e.target.value)}
                    className="w-full px-3 py-2.5 bg-white border border-[#E8E6E3] text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.14em] text-[#6E6A67] mb-1">
                    Strap Type
                  </label>
                  <input
                    value={strapType}
                    onChange={(e) => setStrapType(e.target.value)}
                    placeholder="Integrated Steel Bracelet"
                    className="w-full px-3 py-2.5 bg-white border border-[#E8E6E3] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.14em] text-[#6E6A67] mb-1">
                    Water Resistance
                  </label>
                  <input
                    value={waterResist}
                    onChange={(e) => setWaterResist(e.target.value)}
                    placeholder="50m"
                    className="w-full px-3 py-2.5 bg-white border border-[#E8E6E3] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.14em] text-[#6E6A67] mb-1">
                    Reference No (Optional)
                  </label>
                  <input
                    value={referenceNo}
                    onChange={(e) => setReferenceNo(e.target.value)}
                    placeholder="RS-2026-001"
                    className="w-full px-3 py-2.5 bg-white border border-[#E8E6E3] text-sm"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-[#19110B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={isFeatured}
                  onChange={(e) => setIsFeatured(e.target.checked)}
                  className="accent-[#19110B]"
                />
                Feature this watch near the top
              </label>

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
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] uppercase tracking-[0.14em] text-[#6E6A67]">
                    Image URLs (one per line) or Upload Photo
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.14em] cursor-pointer underline">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingImg ? "Uploading..." : "Upload File"}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleImageUpload(e, "create")}
                      className="hidden"
                    />
                  </label>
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
            {watches.map((w, idx) => (
              <div
                key={w.id}
                className="p-4 flex flex-wrap items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3 sm:gap-4 min-w-[240px]">
                  {/* Position Controls */}
                  <div className="flex flex-col items-center gap-0.5 text-[#6E6A67]">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveWatchOrder(idx, -1)}
                      className="p-0.5 hover:text-[#19110B] disabled:opacity-25 cursor-pointer"
                      title="Move up"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-[10px] font-mono">#{idx + 1}</span>
                    <button
                      type="button"
                      disabled={idx === watches.length - 1}
                      onClick={() => moveWatchOrder(idx, 1)}
                      className="p-0.5 hover:text-[#19110B] disabled:opacity-25 cursor-pointer"
                      title="Move down"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <img
                    src={w.images[0] || ""}
                    alt={w.name}
                    className="w-14 h-16 object-cover bg-[#F6F5F3]"
                  />
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.16em] text-[#8A8580]">
                      {w.brand}
                    </p>
                    <p className="text-sm font-medium">{w.name}</p>
                    <p className="text-xs text-[#6E6A67]">
                      {w.collection} · {w.movement} · {w.dialSizeMm} mm
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <div>
                    <span className="text-[#6E6A67] mr-1">Price:</span>
                    <strong>{formatINR(w.pricePaise)}</strong>
                  </div>

                  <div>
                    <span className="text-[#6E6A67] mr-1">Stock:</span>
                    <strong>{w.stock}</strong>
                  </div>

                  <button
                    onClick={() => openEditModal(w)}
                    className="flex items-center gap-1 px-3 py-1.5 border border-[#E8E6E3] hover:border-[#19110B] text-[10px] uppercase tracking-[0.14em] cursor-pointer"
                  >
                    <Pencil className="w-3 h-3" /> Edit
                  </button>

                  <button
                    onClick={() =>
                      updateWatchField(w.id, { isActive: !w.isActive })
                    }
                    className={`flex items-center gap-1 px-3 py-1.5 border text-[10px] uppercase tracking-[0.14em] cursor-pointer ${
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

                  <button
                    onClick={() => handleDeleteWatch(w)}
                    className="p-1.5 border border-[#E8E6E3] hover:border-red-600 text-[#6E6A67] hover:text-red-600 cursor-pointer"
                    title="Delete or Archive"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* FULL EDIT WATCH MODAL */}
      {editingWatch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-[2px] p-4">
          <div className="bg-white w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-2xl border border-[#E8E6E3]">
            <div className="flex items-center justify-between border-b border-[#E8E6E3] pb-4">
              <h2 className="text-xs uppercase tracking-[0.2em] font-medium">
                Edit Timepiece
              </h2>
              <button
                onClick={() => setEditingWatch(null)}
                className="p-1 hover:opacity-60 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.14em] text-[#6E6A67] mb-1">
                    Brand
                  </label>
                  <select
                    value={editBrand}
                    onChange={(e) => setEditBrand(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E8E6E3] text-sm bg-white"
                  >
                    {brands.map((b) => (
                      <option key={b.id} value={b.name}>
                        {b.name}
                      </option>
                    ))}
                    {editBrand && !brands.some((b) => b.name === editBrand) && (
                      <option value={editBrand}>{editBrand}</option>
                    )}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.14em] text-[#6E6A67] mb-1">
                    Watch Name
                  </label>
                  <input
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E8E6E3] text-sm"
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
                    value={editPriceRupees}
                    onChange={(e) => setEditPriceRupees(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E8E6E3] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.14em] text-[#6E6A67] mb-1">
                    Stock
                  </label>
                  <input
                    type="number"
                    required
                    min="0"
                    value={editStock}
                    onChange={(e) => setEditStock(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E8E6E3] text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.14em] text-[#6E6A67] mb-1">
                    Category
                  </label>
                  <select
                    value={editCollection}
                    onChange={(e) => setEditCollection(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E8E6E3] text-sm bg-white"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                    {editCollection && !categories.some((c) => c.name === editCollection) && (
                      <option value={editCollection}>{editCollection}</option>
                    )}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.14em] text-[#6E6A67] mb-1">
                    Movement
                  </label>
                  <select
                    value={editMovement}
                    onChange={(e) => setEditMovement(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E8E6E3] text-sm bg-white"
                  >
                    <option value="Quartz">Quartz (Battery)</option>
                    <option value="Automatic">Automatic (Self-Winding)</option>
                    <option value="Manual Mechanical">Manual Mechanical</option>
                    <option value="Chronograph">Chronograph</option>
                    <option value="Digital / Smartwatch">Digital / Smartwatch</option>
                    <option value="Not Specified">Not Specified</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.14em] text-[#6E6A67] mb-1">
                    Case Material
                  </label>
                  <input
                    value={editCaseMaterial}
                    onChange={(e) => setEditCaseMaterial(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E8E6E3] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.14em] text-[#6E6A67] mb-1">
                    Dial Size (mm)
                  </label>
                  <input
                    type="number"
                    value={editDialSizeMm}
                    onChange={(e) => setEditDialSizeMm(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E8E6E3] text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.14em] text-[#6E6A67] mb-1">
                    Strap Type
                  </label>
                  <input
                    value={editStrapType}
                    onChange={(e) => setEditStrapType(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E8E6E3] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.14em] text-[#6E6A67] mb-1">
                    Water Resistance
                  </label>
                  <input
                    value={editWaterResist}
                    onChange={(e) => setEditWaterResist(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E8E6E3] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] uppercase tracking-[0.14em] text-[#6E6A67] mb-1">
                    Reference No
                  </label>
                  <input
                    value={editReferenceNo}
                    onChange={(e) => setEditReferenceNo(e.target.value)}
                    className="w-full px-3 py-2 border border-[#E8E6E3] text-sm"
                  />
                </div>
              </div>

              <label className="inline-flex items-center gap-2 text-xs text-[#19110B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={editIsFeatured}
                  onChange={(e) => setEditIsFeatured(e.target.checked)}
                  className="accent-[#19110B]"
                />
                Featured watch
              </label>

              <div>
                <label className="block text-[11px] uppercase tracking-[0.14em] text-[#6E6A67] mb-1">
                  Description
                </label>
                <textarea
                  rows={3}
                  required
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="w-full px-3 py-2 border border-[#E8E6E3] text-sm"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] uppercase tracking-[0.14em] text-[#6E6A67]">
                    Image URLs (one per line)
                  </label>
                  <label className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-[0.14em] cursor-pointer underline">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingImg ? "Uploading..." : "Upload Photo"}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleImageUpload(e, "edit")}
                      className="hidden"
                    />
                  </label>
                </div>
                <textarea
                  rows={3}
                  value={editImagesText}
                  onChange={(e) => setEditImagesText(e.target.value)}
                  className="w-full px-3 py-2 border border-[#E8E6E3] text-xs font-mono"
                />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingWatch(null)}
                  className="px-6 py-2.5 border border-[#E8E6E3] text-[11px] uppercase tracking-[0.16em] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-6 py-2.5 bg-[#19110B] text-white text-[11px] uppercase tracking-[0.16em] cursor-pointer disabled:opacity-50"
                >
                  {savingEdit ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* TAB 2: CATEGORIES */}
      {!loading && tab === "categories" && (
        <div className="space-y-8">
          <form
            onSubmit={handleCreateCategory}
            className="border border-[#E8E6E3] bg-[#FAFAF9] p-6 space-y-4"
          >
            <h2 className="text-xs uppercase tracking-[0.2em] font-medium">
              Create New Category
            </h2>
            <p className="text-xs text-[#6E6A67]">
              Categories appear as the top blocks on the homepage and as expandable sections in the Left Sidebar (`≡ Menu`).
            </p>
            <div className="flex flex-wrap gap-3">
              <input
                required
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                placeholder="e.g. Men's Watch, Women's Watch, Couple Watches, Sunglasses"
                className="flex-1 min-w-[240px] px-3 py-2.5 bg-white border border-[#E8E6E3] text-sm"
              />
              <button
                type="submit"
                className="px-8 py-2.5 bg-[#19110B] text-white text-[11px] uppercase tracking-[0.2em] cursor-pointer"
              >
                Add Category
              </button>
            </div>
          </form>

          <div className="border border-[#E8E6E3] divide-y divide-[#E8E6E3]">
            {categories.map((c, idx) => (
              <div
                key={c.id}
                className="p-4 flex flex-wrap items-center justify-between gap-4"
              >
                <div className="flex items-center gap-4">
                  <div className="flex flex-col items-center gap-0.5 text-[#6E6A67]">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveCategoryOrder(idx, -1)}
                      className="p-0.5 hover:text-[#19110B] disabled:opacity-25 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-[10px] font-mono">#{idx + 1}</span>
                    <button
                      type="button"
                      disabled={idx === categories.length - 1}
                      onClick={() => moveCategoryOrder(idx, 1)}
                      className="p-0.5 hover:text-[#19110B] disabled:opacity-25 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div>
                    <p className="text-sm font-medium">{c.name}</p>
                    <p className="text-xs text-[#6E6A67]">
                      {watches.filter((w) => w.collection.toLowerCase() === c.name.toLowerCase()).length} watches
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleRenameCategory(c)}
                    className="flex items-center gap-1 px-3 py-1.5 border border-[#E8E6E3] hover:border-[#19110B] text-[10px] uppercase tracking-[0.14em] cursor-pointer"
                  >
                    <Pencil className="w-3 h-3" /> Rename
                  </button>
                  <button
                    onClick={() => handleDeleteCategory(c)}
                    className="p-1.5 border border-[#E8E6E3] hover:border-red-600 text-[#6E6A67] hover:text-red-600 cursor-pointer"
                    title="Delete category"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: BRANDS */}
      {!loading && tab === "brands" && (
        <div className="space-y-8">
          <form
            onSubmit={handleCreateBrand}
            className="border border-[#E8E6E3] bg-[#FAFAF9] p-6 space-y-4"
          >
            <h2 className="text-xs uppercase tracking-[0.2em] font-medium">
              Create New Brand Section
            </h2>
            <p className="text-xs text-[#6E6A67]">
              Add a brand (e.g. Rado, Fossil, G-Shock) and upload its cover photo. It will appear on the homepage and in the Add Watch dropdown.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] uppercase tracking-[0.14em] text-[#6E6A67] mb-1">
                  Brand Name
                </label>
                <input
                  required
                  value={newBrandName}
                  onChange={(e) => setNewBrandName(e.target.value)}
                  placeholder="e.g. Rado"
                  className="w-full px-3 py-2.5 bg-white border border-[#E8E6E3] text-sm"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] uppercase tracking-[0.14em] text-[#6E6A67]">
                    Brand Cover Photo
                  </label>
                  <label className="inline-flex items-center gap-1 text-[11px] uppercase tracking-[0.14em] cursor-pointer underline">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingImg ? "Uploading..." : "Upload Cover"}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleImageUpload(e, "newBrand")}
                      className="hidden"
                    />
                  </label>
                </div>
                <input
                  value={newBrandCover}
                  onChange={(e) => setNewBrandCover(e.target.value)}
                  placeholder="https://... or upload cover photo"
                  className="w-full px-3 py-2.5 bg-white border border-[#E8E6E3] text-sm"
                />
              </div>
            </div>
            <button
              type="submit"
              className="px-8 py-3 bg-[#19110B] text-white text-[11px] uppercase tracking-[0.2em] cursor-pointer"
            >
              Create Brand
            </button>
          </form>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
            {brands.map((b) => (
              <div key={b.id} className="border border-[#E8E6E3] bg-white">
                <div className="aspect-[4/3] bg-[#F6F5F3] overflow-hidden">
                  {b.coverImage && (
                    <img
                      src={b.coverImage}
                      alt={b.name}
                      className="w-full h-full object-cover"
                    />
                  )}
                </div>
                <div className="p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-medium">{b.name}</p>
                    <span className="text-[11px] text-[#6E6A67]">
                      {watches.filter((w) => w.brand === b.name).length} watches
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        setEditingBrand(b);
                        setEditBrandName(b.name);
                        setEditBrandCover(b.coverImage || "");
                      }}
                      className="flex-1 py-1.5 border border-[#E8E6E3] hover:border-[#19110B] text-[10px] uppercase tracking-[0.14em] cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => handleDeleteBrand(b)}
                      className="p-1.5 border border-[#E8E6E3] hover:border-red-600 text-[#6E6A67] hover:text-red-600 cursor-pointer"
                      title="Delete brand"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {editingBrand && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-[2px] p-4">
              <div className="bg-white w-full max-w-md p-6 space-y-5 shadow-2xl border border-[#E8E6E3]">
                <div className="flex items-center justify-between border-b border-[#E8E6E3] pb-3">
                  <h2 className="text-xs uppercase tracking-[0.2em] font-medium">
                    Edit Brand
                  </h2>
                  <button
                    onClick={() => setEditingBrand(null)}
                    className="p-1 hover:opacity-60 cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <form onSubmit={handleSaveBrandEdit} className="space-y-4">
                  <div>
                    <label className="block text-[11px] uppercase tracking-[0.14em] text-[#6E6A67] mb-1">
                      Brand Name
                    </label>
                    <input
                      required
                      value={editBrandName}
                      onChange={(e) => setEditBrandName(e.target.value)}
                      className="w-full px-3 py-2 border border-[#E8E6E3] text-sm"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] uppercase tracking-[0.14em] text-[#6E6A67]">
                        Cover Photo
                      </label>
                      <label className="inline-flex items-center gap-1 text-[11px] uppercase tracking-[0.14em] cursor-pointer underline">
                        <Upload className="w-3.5 h-3.5" />
                        <span>{uploadingImg ? "Uploading..." : "Upload Cover"}</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleImageUpload(e, "editBrand")}
                          className="hidden"
                        />
                      </label>
                    </div>
                    <input
                      value={editBrandCover}
                      onChange={(e) => setEditBrandCover(e.target.value)}
                      className="w-full px-3 py-2 border border-[#E8E6E3] text-sm"
                    />
                  </div>
                  <div className="flex justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => setEditingBrand(null)}
                      className="px-5 py-2 border border-[#E8E6E3] text-[11px] uppercase tracking-[0.14em] cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 bg-[#19110B] text-white text-[11px] uppercase tracking-[0.14em] cursor-pointer"
                    >
                      Save Brand
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: ORDERS & PAYMENT LEDGER */}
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
                    {(order.courierName || order.trackingNumber) && (
                      <p className="text-[#19110B] mt-1 font-medium">
                        Tracking: {order.courierName ? `${order.courierName} · ` : ""}
                        {order.trackingNumber}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-4">
                    <span className="text-base font-medium">
                      {formatINR(order.totalPaise)}
                    </span>
                    <select
                      value={order.status}
                      onChange={(e) =>
                        updateOrderStatus(order, e.target.value)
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
