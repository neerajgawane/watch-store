"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useState,
  useSyncExternalStore,
} from "react";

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
  setOwnerId: (userId: string | null) => void;
}

const CartContext = createContext<CartContextValue | null>(null);
const STORAGE_KEY = "chrono_atelier_bag_v1";
const WISHLIST_KEY = "chrono_atelier_wishlist_v1";
const EMPTY_CART: CartItem[] = [];
const EMPTY_WISHLIST: WishlistItem[] = [];

function createLocalStorageStore<T>(keyPrefix: string, empty: T) {
  let ownerKey = "guest";
  let cachedRaw: string | null | undefined = undefined;
  let cachedValue: T = empty;
  const listeners = new Set<() => void>();

  const getKey = () => `${keyPrefix}_${ownerKey}`;

  const subscribe = (cb: () => void) => {
    listeners.add(cb);
    const onStorage = (e: StorageEvent) => {
      if (e.key === getKey()) {
        cachedRaw = undefined;
        cb();
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(cb);
      window.removeEventListener("storage", onStorage);
    };
  };

  const getSnapshot = (): T => {
    try {
      const raw = localStorage.getItem(getKey());
      if (raw !== cachedRaw) {
        cachedRaw = raw;
        if (raw) {
          const parsed = JSON.parse(raw);
          cachedValue = Array.isArray(parsed) ? (parsed as T) : empty;
        } else {
          cachedValue = empty;
        }
      }
      return cachedValue;
    } catch {
      return empty;
    }
  };

  const getServerSnapshot = (): T => empty;

  const setValue = (updater: (prev: T) => T) => {
    const next = updater(getSnapshot());
    try {
      const raw = JSON.stringify(next);
      localStorage.setItem(getKey(), raw);
      cachedRaw = raw;
      cachedValue = next;
    } catch {
      // Ignore storage quota errors
    }
    listeners.forEach((cb) => cb());
  };

  const setOwner = (nextOwner: string) => {
    if (nextOwner === ownerKey) return;
    ownerKey = nextOwner;
    cachedRaw = undefined;
    listeners.forEach((cb) => cb());
  };

  return { subscribe, getSnapshot, getServerSnapshot, setValue, setOwner };
}

const cartStore = createLocalStorageStore<CartItem[]>(STORAGE_KEY, EMPTY_CART);
const wishlistStore = createLocalStorageStore<WishlistItem[]>(
  WISHLIST_KEY,
  EMPTY_WISHLIST
);

export function CartProvider({ children }: { children: React.ReactNode }) {
  const items = useSyncExternalStore(
    cartStore.subscribe,
    cartStore.getSnapshot,
    cartStore.getServerSnapshot
  );
  const wishlist = useSyncExternalStore(
    wishlistStore.subscribe,
    wishlistStore.getSnapshot,
    wishlistStore.getServerSnapshot
  );
  const setItems = cartStore.setValue;
  const setWishlist = wishlistStore.setValue;
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isWishlistOpen, setIsWishlistOpen] = useState(false);

  const setOwnerId = useCallback((userId: string | null) => {
    const next = userId || "guest";
    cartStore.setOwner(next);
    wishlistStore.setOwner(next);
  }, []);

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

  const clearCart = () => setItems(() => []);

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
        setOwnerId,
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
