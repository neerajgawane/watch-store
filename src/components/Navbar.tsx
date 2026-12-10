"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ShoppingBag,
  User,
  X,
  Trash2,
  Plus,
  Minus,
  ShieldCheck,
  Menu,
  Search,
  Heart,
} from "lucide-react";
import { useCart } from "./CartContext";
import { formatINR } from "@/lib/format";

interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: "CUSTOMER" | "ADMIN";
}

interface NavCategory {
  id: string;
  name: string;
  slug: string;
  brands: string[];
}

export function Navbar({ storeName }: { storeName: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const {
    items,
    isDrawerOpen,
    openDrawer,
    closeDrawer,
    updateQty,
    removeItem,
    totalItems,
    totalPaise,
    wishlist,
    isWishlistOpen,
    openWishlist,
    closeWishlist,
    toggleWishlist,
    setOwnerId,
  } = useCart();

  const [user, setUser] = useState<AuthUser | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [navHierarchy, setNavHierarchy] = useState<NavCategory[]>([]);
  const [expandedCat, setExpandedCat] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => {
        setUser(d.user || null);
        setOwnerId(d.user?.id || null);
      })
      .catch(() => {});
  }, [pathname, setOwnerId]);

  useEffect(() => {
    fetch("/api/nav")
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.hierarchy)) {
          setNavHierarchy(d.hierarchy);
          if (d.hierarchy.length > 0) {
            setExpandedCat((prev) => prev ?? d.hierarchy[0].id);
          }
        }
      })
      .catch(() => {});
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchText.trim();
    setSearchOpen(false);
    router.push(q ? `/?q=${encodeURIComponent(q)}` : "/");
  };

  return (
    <>
      <header className="sticky top-0 z-40 bg-white border-b border-[#EAE8E4]">
        <div className="px-3.5 sm:px-6 md:px-10 h-14 sm:h-16 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
          {/* Left: Menu & Visible Search Button */}
          <div className="flex items-center justify-self-start gap-2.5 sm:gap-5 text-[13px] font-normal text-[#19110B] min-w-0">
            <button
              type="button"
              onClick={() => setMenuOpen(true)}
              className="flex items-center gap-1.5 p-1.5 -ml-1.5 hover:opacity-60 transition-opacity cursor-pointer shrink-0 touch-manipulation"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4 stroke-[1.5]" />
              <span className="hidden sm:inline">Menu</span>
            </button>
            <button
              type="button"
              onClick={() => setSearchOpen((v) => !v)}
              className="flex items-center gap-1.5 p-1.5 hover:opacity-60 transition-opacity cursor-pointer shrink-0 touch-manipulation"
              aria-label="Search timepieces"
            >
              <Search className="w-4 h-4 stroke-[1.5]" />
              <span className="hidden md:inline">Search</span>
            </button>
          </div>

          {/* Centered Brand Wordmark */}
          <Link
            href="/"
            className="justify-self-center text-center text-sm sm:text-base md:text-xl tracking-[0.2em] sm:tracking-[0.26em] uppercase font-medium text-[#19110B] whitespace-nowrap px-1"
          >
            {storeName}
          </Link>

          {/* Right: Orders (desktop), Wishlist, Account, Bag */}
          <div className="flex items-center justify-self-end gap-3 sm:gap-5 text-[13px] text-[#19110B] shrink-0">
            <Link
              href="/orders"
              className="hidden md:inline hover:opacity-60 transition-opacity"
            >
              My Orders
            </Link>
            {user?.role === "ADMIN" && (
              <Link
                href="/admin"
                className="hidden sm:inline text-amber-800 hover:opacity-70 transition-opacity font-medium"
              >
                Admin
              </Link>
            )}

            {/* Wishlist Heart Button */}
            <button
              type="button"
              onClick={openWishlist}
              className="relative p-1 hover:opacity-60 transition-opacity cursor-pointer touch-manipulation"
              aria-label="Wishlist"
            >
              <Heart className="w-4 h-4 stroke-[1.5]" />
              {wishlist.length > 0 && (
                <span
                  style={{ position: "absolute", top: "-4px", right: "-5px" }}
                  className="inline-flex items-center justify-center min-w-[15px] h-[15px] px-1 text-[9px] font-medium rounded-full bg-[#19110B] text-white leading-none"
                >
                  {wishlist.length}
                </span>
              )}
            </button>

            {/* Profile / Sign In */}
            <Link
              href={user ? "/profile" : "/login"}
              className="flex items-center gap-1.5 hover:opacity-70 transition-opacity"
              aria-label="Account"
            >
              {user ? (
                <>
                  <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[#19110B] text-white text-[10px] font-medium tracking-wider">
                    {user.name
                      .split(" ")
                      .map((p) => p[0])
                      .join("")
                      .slice(0, 2)
                      .toUpperCase()}
                  </span>
                  <span className="hidden md:inline text-[12px]">
                    {user.name.split(" ")[0]}
                  </span>
                </>
              ) : (
                <>
                  <User className="w-4 h-4 stroke-[1.5]" />
                  <span className="hidden md:inline text-[12px]">Sign In</span>
                </>
              )}
            </Link>

            {/* Bag Button with badge overlapping top-right */}
            <button
              type="button"
              onClick={openDrawer}
              className="relative p-1 hover:opacity-60 transition-opacity cursor-pointer touch-manipulation"
              aria-label="Shopping Bag"
            >
              <ShoppingBag className="w-4 h-4 stroke-[1.5]" />
              {totalItems > 0 && (
                <span
                  style={{ position: "absolute", top: "-4px", right: "-5px" }}
                  className="inline-flex items-center justify-center min-w-[15px] h-[15px] px-1 text-[9px] font-medium rounded-full bg-[#19110B] text-white leading-none"
                >
                  {totalItems}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Expandable Search Bar */}
        {searchOpen && (
          <form
            onSubmit={handleSearchSubmit}
            className="border-t border-[#EAE8E4] bg-white px-4 sm:px-10 py-3 flex items-center gap-3"
          >
            <Search className="w-4 h-4 text-[#6E6A67] shrink-0" />
            <input
              type="text"
              autoFocus
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Search watches, models, or movement..."
              className="flex-1 text-sm outline-none bg-transparent"
            />
            <button
              type="submit"
              className="px-4 py-1.5 rounded-full bg-[#19110B] text-white text-[11px] uppercase tracking-[0.14em] cursor-pointer"
            >
              Search
            </button>
            <button
              type="button"
              onClick={() => setSearchOpen(false)}
              className="p-1 text-[#6E6A67] hover:text-[#19110B] cursor-pointer"
              aria-label="Close search"
            >
              <X className="w-4 h-4" />
            </button>
          </form>
        )}
      </header>

      {/* Left Slide-Out Menu Drawer */}
      {menuOpen && (
        <div className="fixed inset-0 z-50 flex bg-black/35 backdrop-blur-[2px]">
          <div className="w-full max-w-xs bg-white h-full flex flex-col p-6 shadow-2xl">
            <div className="flex items-center justify-between pb-6 border-b border-[#E8E6E3]">
              <span className="text-xs uppercase tracking-[0.22em] font-medium">
                {storeName}
              </span>
              <button
                onClick={() => setMenuOpen(false)}
                className="p-1 hover:opacity-60 cursor-pointer"
              >
                <X className="w-5 h-5 stroke-[1.5]" />
              </button>
            </div>
            <nav className="flex flex-col py-4 text-sm overflow-y-auto flex-1">
              <Link
                href="/"
                onClick={() => setMenuOpen(false)}
                className="py-3.5 border-b border-[#E8E6E3] uppercase tracking-[0.14em] font-medium text-sm hover:opacity-70"
              >
                All Products
              </Link>

              {navHierarchy.map((cat) => {
                const isOpen = expandedCat === cat.id;
                return (
                  <div key={cat.id} className="border-b border-[#E8E6E3]">
                    <div className="flex items-center justify-between py-3.5">
                      <Link
                        href={`/?category=${encodeURIComponent(cat.name)}`}
                        onClick={() => setMenuOpen(false)}
                        className="uppercase tracking-[0.12em] text-sm font-normal hover:underline flex-1"
                      >
                        {cat.name}
                      </Link>
                      {cat.brands.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedCat(isOpen ? null : cat.id)
                          }
                          className="p-1 text-[#6E6A67] hover:text-[#19110B] cursor-pointer"
                          aria-label={`Toggle ${cat.name} brands`}
                        >
                          {isOpen ? (
                            <Minus className="w-4 h-4" />
                          ) : (
                            <Plus className="w-4 h-4" />
                          )}
                        </button>
                      )}
                    </div>

                    {isOpen && cat.brands.length > 0 && (
                      <div className="pb-3 pl-2 flex flex-col gap-2">
                        {cat.brands.map((brandName) => (
                          <Link
                            key={brandName}
                            href={`/?category=${encodeURIComponent(cat.name)}&brand=${encodeURIComponent(brandName)}`}
                            onClick={() => setMenuOpen(false)}
                            className="text-xs uppercase tracking-[0.14em] text-[#4A4643] hover:text-[#19110B] hover:underline py-0.5"
                          >
                            {brandName}
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}

              <p className="text-[10px] uppercase tracking-[0.2em] text-[#6E6A67] pt-5 pb-2">
                Client Services
              </p>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false);
                  openWishlist();
                }}
                className="text-left py-1.5 hover:underline cursor-pointer"
              >
                Wishlist ({wishlist.length})
              </button>
              <Link href="/orders" onClick={() => setMenuOpen(false)} className="py-1.5 hover:underline">
                My Orders &amp; Receipts
              </Link>
              <Link href={user ? "/profile" : "/login"} onClick={() => setMenuOpen(false)} className="py-1.5 hover:underline">
                {user ? `My Profile (${user.name})` : "Sign In / Register"}
              </Link>
              {user?.role === "ADMIN" && (
                <Link
                  href="/admin"
                  onClick={() => setMenuOpen(false)}
                  className="py-1.5 text-amber-800 font-medium hover:underline"
                >
                  Admin Console
                </Link>
              )}
              <Link
                href="/policies/shipping-refund"
                onClick={() => setMenuOpen(false)}
                className="text-[#6E6A67] hover:underline pt-4 mt-2 border-t border-[#F0EEEB]"
              >
                Shipping &amp; Refunds
              </Link>
            </nav>
          </div>
          <div className="flex-1" onClick={() => setMenuOpen(false)} />
        </div>
      )}

      {/* Slide-Over Wishlist Drawer */}
      {isWishlistOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/35 backdrop-blur-[2px]">
          <div className="w-full max-w-md bg-white h-full flex flex-col shadow-2xl">
            <div className="px-6 py-5 border-b border-[#E8E6E3] flex items-center justify-between">
              <h2 className="text-xs uppercase tracking-[0.22em] font-medium">
                Wishlist ({wishlist.length})
              </h2>
              <button
                onClick={closeWishlist}
                className="p-1 hover:opacity-60 cursor-pointer"
                aria-label="Close wishlist"
              >
                <X className="w-5 h-5 stroke-[1.5]" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6">
              {wishlist.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center py-16">
                  <Heart className="w-8 h-8 stroke-[1.2] text-[#6E6A67] mb-3" />
                  <p className="text-sm text-[#6E6A67] mb-4">
                    Tap the heart on any timepiece to save it here.
                  </p>
                  <button
                    onClick={closeWishlist}
                    className="px-8 py-3 rounded-full border border-[#19110B] text-xs hover:bg-[#19110B] hover:text-white transition-colors cursor-pointer"
                  >
                    Explore Timepieces
                  </button>
                </div>
              ) : (
                wishlist.map((item) => (
                  <div
                    key={item.watchId}
                    className="flex gap-4 pb-6 border-b border-[#F0EEEB]"
                  >
                    <Link
                      href={`/watches/${item.slug}`}
                      onClick={closeWishlist}
                      className="w-20 h-24 bg-[#F6F5F3] shrink-0 overflow-hidden"
                    >
                      <img
                        src={item.image}
                        alt={item.name}
                        className="w-full h-full object-cover"
                      />
                    </Link>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          href={`/watches/${item.slug}`}
                          onClick={closeWishlist}
                          className="text-sm font-medium text-[#19110B] truncate hover:underline"
                        >
                          {item.name}
                        </Link>
                        <button
                          onClick={() => toggleWishlist(item)}
                          className="text-[#6E6A67] hover:text-red-600 cursor-pointer"
                          aria-label="Remove from wishlist"
                        >
                          <Trash2 className="w-4 h-4 stroke-[1.5]" />
                        </button>
                      </div>
                      <p className="text-xs text-[#6E6A67] mt-1">
                        {formatINR(item.pricePaise)}
                      </p>
                      <Link
                        href={`/watches/${item.slug}`}
                        onClick={closeWishlist}
                        className="inline-block mt-3 text-[11px] uppercase tracking-[0.16em] underline"
                      >
                        View Watch
                      </Link>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Luxury Slide-Over Bag Drawer */}
      {isDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/35 backdrop-blur-[2px]">
          <div className="w-full max-w-md bg-white h-full flex flex-col shadow-2xl">
            <div className="px-6 py-5 border-b border-[#E8E6E3] flex items-center justify-between">
              <h2 className="text-xs uppercase tracking-[0.22em] font-medium">
                Selection ({totalItems})
              </h2>
              <button
                onClick={closeDrawer}
                className="p-1 hover:opacity-60 cursor-pointer"
                aria-label="Close bag"
              >
                <X className="w-5 h-5 stroke-[1.5]" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6">
              {items.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center py-16">
                  <p className="text-sm text-[#6E6A67] mb-4">Your bag is currently empty.</p>
                  <button
                    onClick={closeDrawer}
                    className="px-8 py-3 rounded-full border border-[#19110B] text-xs hover:bg-[#19110B] hover:text-white transition-colors cursor-pointer"
                  >
                    Explore Timepieces
                  </button>
                </div>
              ) : (
                items.map((item) => (
                  <div
                    key={item.watchId}
                    className="flex gap-4 pb-6 border-b border-[#F0EEEB]"
                  >
                    <Link
                      href={`/watches/${item.slug}`}
                      onClick={closeDrawer}
                      className="w-20 h-24 bg-[#F6F5F3] shrink-0 overflow-hidden"
                    >
                      <img
                        src={item.image}
                        alt={item.name}
                        className="w-full h-full object-cover"
                      />
                    </Link>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          href={`/watches/${item.slug}`}
                          onClick={closeDrawer}
                          className="text-sm font-medium text-[#19110B] truncate hover:underline"
                        >
                          {item.name}
                        </Link>
                        <button
                          onClick={() => removeItem(item.watchId)}
                          className="text-[#6E6A67] hover:text-red-600 cursor-pointer"
                          aria-label="Remove item"
                        >
                          <Trash2 className="w-4 h-4 stroke-[1.5]" />
                        </button>
                      </div>
                      <p className="text-xs text-[#6E6A67] mt-1">
                        {formatINR(item.pricePaise)}
                      </p>
                      <div className="flex items-center gap-3 mt-3">
                        <div className="inline-flex items-center border border-[#E8E6E3]">
                          <button
                            onClick={() => updateQty(item.watchId, item.quantity - 1)}
                            className="p-1.5 hover:bg-[#F6F5F3] cursor-pointer"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="px-3 text-xs">{item.quantity}</span>
                          <button
                            onClick={() => updateQty(item.watchId, item.quantity + 1)}
                            className="p-1.5 hover:bg-[#F6F5F3] cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {items.length > 0 && (
              <div className="p-6 border-t border-[#E8E6E3] bg-[#FAFAF9] space-y-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-[#6E6A67] uppercase tracking-[0.14em] text-xs">
                    Subtotal (Incl. Taxes)
                  </span>
                  <span className="font-medium text-base">{formatINR(totalPaise)}</span>
                </div>
                <Link
                  href="/checkout"
                  onClick={closeDrawer}
                  className="block w-full py-3.5 rounded-full bg-[#19110B] text-white text-center text-xs hover:bg-black transition-colors"
                >
                  Proceed to Checkout
                </Link>
                <div className="flex items-center justify-center gap-1.5 text-[11px] text-[#6E6A67]">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Secured by Razorpay</span>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
