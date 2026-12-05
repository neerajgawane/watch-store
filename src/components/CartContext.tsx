"use client";

import React, { createContext, useContext, useEffect, useState } from "react";

export interface CartItem {
  watchId: string;
  slug: string;
  name: string;
  pricePaise: number;
  image: string;
  quantity: number;
  maxStock: number;
}

export interface WishlistItem {
  watchId: string;
  slug: string;
  name: string;
  pricePaise: number;
  image: string;
}

interface CartContextValue {
  items: CartItem[];
  isDrawerOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
  addItem: (item: Omit<CartItem, "quantity">, qty?: number) => void;
  updateQty: (watchId: string, quantity: number) => void;
  removeItem: (watchId: string) => void;
  clearCart: () => void;
  totalItems: number;
  totalPaise: number;
  wishlist: WishlistItem[];
  isWishlistOpen: boolean;
  openWishlist: () => void;
  closeWishlist: () => void;
  toggleWishlist: (item: WishlistItem) => void;
  isWishlisted: (watchId: string) => boolean;
}

const CartContext = createContext<CartContextValue | null>(null);
const STORAGE_KEY = "chrono_atelier_bag_v1";
const WISHLIST_KEY = "chrono_atelier_wishlist_v1";

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [wishlist, setWishlist] = useState<WishlistItem[]>([]);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isWishlistOpen, setIsWishlistOpen] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setItems(parsed);
      }
      const rawWish = localStorage.getItem(WISHLIST_KEY);
      if (rawWish) {
        const parsedWish = JSON.parse(rawWish);
        if (Array.isArray(parsedWish)) setWishlist(parsedWish);
      }
    } catch {
      // Ignore invalid local storage
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignore storage quota errors
    }
  }, [items, hydrated]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      localStorage.setItem(WISHLIST_KEY, JSON.stringify(wishlist));
    } catch {
      // Ignore storage quota errors
    }
  }, [wishlist, hydrated]);

  const addItem = (item: Omit<CartItem, "quantity">, qty = 1) => {
    setItems((prev) => {
      const existing = prev.find((i) => i.watchId === item.watchId);
      if (existing) {
        const nextQty = Math.min(existing.quantity + qty, item.maxStock);
        return prev.map((i) =>
          i.watchId === item.watchId ? { ...i, quantity: nextQty } : i
        );
      }
      return [...prev, { ...item, quantity: Math.min(qty, item.maxStock) }];
    });
    setIsDrawerOpen(true);
  };

  const updateQty = (watchId: string, quantity: number) => {
    if (quantity <= 0) {
      removeItem(watchId);
      return;
    }
    setItems((prev) =>
      prev.map((i) =>
        i.watchId === watchId
          ? { ...i, quantity: Math.min(quantity, i.maxStock) }
          : i
      )
    );
  };

  const removeItem = (watchId: string) => {
    setItems((prev) => prev.filter((i) => i.watchId !== watchId));
  };

  const clearCart = () => setItems([]);

  const toggleWishlist = (item: WishlistItem) => {
    setWishlist((prev) => {
      const exists = prev.some((w) => w.watchId === item.watchId);
      if (exists) return prev.filter((w) => w.watchId !== item.watchId);
      return [item, ...prev];
    });
  };

  const isWishlisted = (watchId: string) =>
    wishlist.some((w) => w.watchId === watchId);

  const totalItems = items.reduce((sum, i) => sum + i.quantity, 0);
  const totalPaise = items.reduce((sum, i) => sum + i.pricePaise * i.quantity, 0);

  return (
    <CartContext.Provider
      value={{
        items,
        isDrawerOpen,
        openDrawer: () => setIsDrawerOpen(true),
        closeDrawer: () => setIsDrawerOpen(false),
        addItem,
        updateQty,
        removeItem,
        clearCart,
        totalItems,
        totalPaise,
        wishlist,
        isWishlistOpen,
        openWishlist: () => setIsWishlistOpen(true),
        closeWishlist: () => setIsWishlistOpen(false),
        toggleWishlist,
        isWishlisted,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within CartProvider");
  return ctx;
}
