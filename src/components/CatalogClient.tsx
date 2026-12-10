"use client";

import React, { useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { SlidersHorizontal, X, Search } from "lucide-react";
import { WatchCard, WatchCardData } from "./WatchCard";

export interface BrandCardData {
  id: string;
  name: string;
  slug: string;
  coverImage: string | null;
}

const MOVEMENTS = [
  "All",
  "Automatic",
  "Quartz",
  "Manual Mechanical",
  "Chronograph",
  "Digital / Smartwatch",
];

function matchesCategory(watchCollection: string, selected: string): boolean {
  if (selected === "All") return true;
  const col = watchCollection.toLowerCase();
  const sel = selected.toLowerCase();
  if (col === sel) return true;
  if (sel.includes("men") && !sel.includes("women") && (col === "gents" || col === "men's" || col === "men's watch")) return true;
  if (sel.includes("women") && (col === "ladies" || col === "women's" || col === "women's watch")) return true;
  return false;
}

export function CatalogClient({
  watches,
  brands = [],
  categories = ["Men's Watch", "Women's Watch", "Couple Watches", "Unisex"],
  initialCategory = "All",
  initialBrand = "All",
  initialQuery = "",
}: {
  watches: WatchCardData[];
  brands?: BrandCardData[];
  categories?: string[];
  initialCategory?: string;
  initialBrand?: string;
  initialQuery?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const selectedCategory =
    searchParams.get("category") || initialCategory || "All";
  const selectedBrand = searchParams.get("brand") || initialBrand || "All";
  const selectedMovement = searchParams.get("movement") || "All";
  const rawSort = searchParams.get("sort");
  const sortBy: "featured" | "price_asc" | "price_desc" =
    rawSort === "price_asc" || rawSort === "price_desc" ? rawSort : "featured";
  const query = searchParams.get("q") ?? initialQuery ?? "";

  const filterKey = `${selectedCategory}|${selectedBrand}|${selectedMovement}|${sortBy}|${query}`;
  const [pagination, setPagination] = useState<{ key: string; count: number }>({
    key: filterKey,
    count: 8,
  });
  const visibleCount = pagination.key === filterKey ? pagination.count : 8;
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);

  const updateUrlParams = (
    updates: Partial<{
      category: string;
      brand: string;
      movement: string;
      sort: string;
      q: string;
    }>
  ) => {
    const params = new URLSearchParams(searchParams.toString());
    const setOrDel = (
      k: string,
      val: string | undefined,
      defaultVal: string
    ) => {
      if (val === undefined) return;
      if (!val || val === defaultVal) params.delete(k);
      else params.set(k, val);
    };
    setOrDel("category", updates.category, "All");
    setOrDel("brand", updates.brand, "All");
    setOrDel("movement", updates.movement, "All");
    setOrDel("sort", updates.sort, "featured");
    setOrDel("q", updates.q, "");
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const setSelectedCategory = (v: string) => updateUrlParams({ category: v });
  const setSelectedBrand = (v: string) => updateUrlParams({ brand: v });
  const setSelectedMovement = (v: string) => updateUrlParams({ movement: v });
  const setSortBy = (v: "featured" | "price_asc" | "price_desc") =>
    updateUrlParams({ sort: v });
  const setQuery = (v: string) => updateUrlParams({ q: v });
  const resetAllFilters = () =>
    updateUrlParams({
      category: "All",
      brand: "All",
      movement: "All",
      sort: "featured",
      q: "",
    });

  // Merge DB Brand cards with any extra brands found on watches
  const brandCards = useMemo(() => {
    const map = new Map<string, BrandCardData>();
    brands.forEach((b) => map.set(b.name.toLowerCase(), b));
    watches.forEach((w) => {
      if (w.brand && !map.has(w.brand.toLowerCase())) {
        map.set(w.brand.toLowerCase(), {
          id: w.brand,
          name: w.brand,
          slug: w.brand.toLowerCase(),
          coverImage: w.images[0] || null,
        });
      }
    });
    return Array.from(map.values());
  }, [brands, watches]);

  const filtered = useMemo(() => {
    let list = [...watches];

    if (selectedCategory !== "All") {
      list = list.filter((w) => matchesCategory(w.collection, selectedCategory));
    }

    if (selectedBrand !== "All") {
      list = list.filter(
        (w) => (w.brand || "").toLowerCase() === selectedBrand.toLowerCase()
      );
    }

    if (selectedMovement !== "All") {
      list = list.filter(
        (w) => w.movement.toLowerCase() === selectedMovement.toLowerCase()
      );
    }

    if (query.trim()) {
      const q = query.trim().toLowerCase();
      list = list.filter(
        (w) =>
          w.name.toLowerCase().includes(q) ||
          (w.brand || "").toLowerCase().includes(q) ||
          w.collection.toLowerCase().includes(q) ||
          w.movement.toLowerCase().includes(q)
      );
    }

    if (sortBy === "price_asc") {
      list.sort((a, b) => a.pricePaise - b.pricePaise);
    } else if (sortBy === "price_desc") {
      list.sort((a, b) => b.pricePaise - a.pricePaise);
    }

    return list;
  }, [watches, selectedCategory, selectedBrand, selectedMovement, sortBy, query]);

  const displayed = filtered.slice(0, visibleCount);
  const hasMore = visibleCount < filtered.length;

  const activeParts = [
    selectedCategory !== "All" ? selectedCategory : null,
    selectedBrand !== "All" ? selectedBrand : null,
    selectedMovement !== "All" ? selectedMovement : null,
  ].filter(Boolean);
  const activeFilterLabel =
    activeParts.length > 0 ? ` · ${activeParts.join(" / ")}` : "";

  return (
    <div className="relative">
      {/* Row 1: Category Tiles right at the top (Men's Watch, Women's Watch, Couple Watches, etc.) */}
      <section className="bg-white border-b border-[#ECEAE6] py-5">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 md:px-10">
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-2.5 sm:gap-3">
            {categories.map((cat) => {
              const active =
                selectedCategory.toLowerCase() === cat.toLowerCase();
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(active ? "All" : cat)}
                  className={`py-3.5 px-4 text-center text-[11px] sm:text-xs uppercase tracking-[0.16em] font-medium border transition-colors cursor-pointer touch-manipulation ${
                    active
                      ? "bg-[#19110B] text-white border-[#19110B]"
                      : "bg-[#19110B]/95 text-white border-[#19110B] hover:bg-black opacity-90 hover:opacity-100"
                  }`}
                >
                  {cat}
                  {active ? " ✓" : ""}
                </button>
              );
            })}
            {selectedCategory !== "All" && (
              <button
                type="button"
                onClick={() => setSelectedCategory("All")}
                className="py-3.5 px-4 text-center text-[11px] sm:text-xs uppercase tracking-[0.16em] font-medium border border-[#19110B] text-[#19110B] bg-white hover:bg-[#F6F5F3] transition-colors cursor-pointer touch-manipulation"
              >
                View All
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Row 2: Visual Brand Showcase Cards (Cover Photos uploaded by Client) */}
      {brandCards.length > 0 && (
        <section className="bg-[#FAFAF9] border-b border-[#ECEAE6] py-5 sm:py-7">
          <div className="max-w-[1440px] mx-auto px-4 sm:px-6 md:px-10">
            <div className="flex items-center justify-between mb-3.5">
              <p className="text-[10px] uppercase tracking-[0.22em] text-[#6E6A67]">
                Shop by Brand
              </p>
              {selectedBrand !== "All" && (
                <button
                  type="button"
                  onClick={() => setSelectedBrand("All")}
                  className="text-[11px] underline text-[#19110B] cursor-pointer"
                >
                  Show All Brands
                </button>
              )}
            </div>

            <div className="flex items-stretch gap-3 sm:gap-4 overflow-x-auto no-scrollbar pb-1">
              {brandCards.map((b) => {
                const active =
                  selectedBrand.toLowerCase() === b.name.toLowerCase();
                const count = watches.filter(
                  (w) => (w.brand || "").toLowerCase() === b.name.toLowerCase()
                ).length;

                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() =>
                      setSelectedBrand(active ? "All" : b.name)
                    }
                    className={`group shrink-0 w-28 sm:w-36 text-left bg-white border transition-all cursor-pointer touch-manipulation ${
                      active
                        ? "border-[#19110B] ring-1 ring-[#19110B]"
                        : "border-[#E8E6E3] hover:border-[#19110B]"
                    }`}
                  >
                    <div className="aspect-[4/3] w-full bg-[#ECEAE6] overflow-hidden">
                      {b.coverImage && (
                        <img
                          src={b.coverImage}
                          alt={b.name}
                          className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                        />
                      )}
                    </div>
                    <div className="px-2.5 py-2">
                      <p className="text-xs font-medium text-[#19110B] truncate">
                        {b.name}
                      </p>
                      <p className="text-[10px] text-[#6E6A67]">
                        {count} {count === 1 ? "Watch" : "Watches"}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Product Grid */}
      {filtered.length === 0 ? (
        <div className="max-w-[1440px] mx-auto px-5 md:px-10 py-24 text-center border-b border-[#E8E6E3]">
          <p className="text-sm text-[#6E6A67]">
            No timepieces match your current selection.
          </p>
          <button
            onClick={resetAllFilters}
            className="mt-5 px-8 py-3 rounded-full border border-[#19110B] text-xs hover:bg-[#19110B] hover:text-white transition-colors cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-px bg-[#ECEAE6] border-b border-[#ECEAE6]">
            {displayed.map((watch) => (
              <WatchCard key={watch.id} watch={watch} />
            ))}
          </div>

          {hasMore && (
            <div className="py-12 flex justify-center bg-white">
              <button
                onClick={() =>
                  setPagination({ key: filterKey, count: visibleCount + 8 })
                }
                className="px-14 py-3.5 rounded-full border border-[#19110B] text-[13px] font-normal text-[#19110B] hover:bg-[#19110B] hover:text-white transition-colors cursor-pointer"
              >
                View More
              </button>
            </div>
          )}
        </>
      )}

      {/* Floating Bottom-Center Black "Filters" Pill */}
      <div
        style={{
          position: "fixed",
          bottom: "24px",
          left: 0,
          right: 0,
          zIndex: 30,
          display: "flex",
          justifyContent: "center",
          pointerEvents: "none",
        }}
      >
        <button
          type="button"
          onClick={() => setFilterDrawerOpen(true)}
          style={{ pointerEvents: "auto" }}
          className="flex items-center gap-2.5 px-6 py-3 rounded-full bg-[#19110B] text-white text-xs font-normal shadow-xl hover:bg-black transition-transform hover:scale-[1.02] cursor-pointer touch-manipulation"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>Filters{activeFilterLabel}</span>
        </button>
      </div>

      {/* Slide-Over Filter & Sort Drawer */}
      {filterDrawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/35 backdrop-blur-[2px]">
          <div className="w-full max-w-sm bg-white h-full flex flex-col shadow-2xl">
            <div className="px-6 py-5 border-b border-[#E8E6E3] flex items-center justify-between">
              <h2 className="text-sm font-medium text-[#19110B]">
                Filter &amp; Sort ({filtered.length})
              </h2>
              <button
                onClick={() => setFilterDrawerOpen(false)}
                className="p-1 hover:opacity-60 cursor-pointer"
              >
                <X className="w-5 h-5 stroke-[1.5]" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-8">
              {/* Search */}
              <div>
                <label className="block text-[11px] uppercase tracking-[0.16em] text-[#6E6A67] mb-2">
                  Search
                </label>
                <div className="relative flex items-center">
                  <Search className="w-4 h-4 text-[#6E6A67] absolute left-3 pointer-events-none" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search watch or brand..."
                    className="w-full pl-9 pr-3 py-2.5 text-sm border border-[#E8E6E3] focus:border-[#19110B] outline-none"
                  />
                </div>
              </div>

              {/* Category */}
              <div>
                <p className="text-[11px] uppercase tracking-[0.16em] text-[#6E6A67] mb-3">
                  Category
                </p>
                <div className="flex flex-wrap gap-2">
                  {["All", ...categories].map((cat) => {
                    const active =
                      selectedCategory.toLowerCase() === cat.toLowerCase();
                    return (
                      <button
                        key={cat}
                        onClick={() => setSelectedCategory(cat)}
                        className={`px-4 py-2 rounded-full text-xs border transition-colors cursor-pointer ${
                          active
                            ? "bg-[#19110B] text-white border-[#19110B]"
                            : "bg-white text-[#19110B] border-[#E8E6E3] hover:border-[#19110B]"
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Brand */}
              {brandCards.length > 0 && (
                <div>
                  <p className="text-[11px] uppercase tracking-[0.16em] text-[#6E6A67] mb-3">
                    Brand
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => setSelectedBrand("All")}
                      className={`px-4 py-2 rounded-full text-xs border transition-colors cursor-pointer ${
                        selectedBrand === "All"
                          ? "bg-[#19110B] text-white border-[#19110B]"
                          : "bg-white text-[#19110B] border-[#E8E6E3] hover:border-[#19110B]"
                      }`}
                    >
                      All Brands
                    </button>
                    {brandCards.map((b) => {
                      const active =
                        selectedBrand.toLowerCase() === b.name.toLowerCase();
                      return (
                        <button
                          key={b.id}
                          onClick={() => setSelectedBrand(b.name)}
                          className={`px-4 py-2 rounded-full text-xs border transition-colors cursor-pointer ${
                            active
                              ? "bg-[#19110B] text-white border-[#19110B]"
                              : "bg-white text-[#19110B] border-[#E8E6E3] hover:border-[#19110B]"
                          }`}
                        >
                          {b.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Movement */}
              <div>
                <p className="text-[11px] uppercase tracking-[0.16em] text-[#6E6A67] mb-3">
                  Movement
                </p>
                <div className="flex flex-wrap gap-2">
                  {MOVEMENTS.map((mv) => {
                    const active = selectedMovement === mv;
                    return (
                      <button
                        key={mv}
                        onClick={() => setSelectedMovement(mv)}
                        className={`px-4 py-2 rounded-full text-xs border transition-colors cursor-pointer ${
                          active
                            ? "bg-[#19110B] text-white border-[#19110B]"
                            : "bg-white text-[#19110B] border-[#E8E6E3] hover:border-[#19110B]"
                        }`}
                      >
                        {mv}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Sort */}
              <div>
                <p className="text-[11px] uppercase tracking-[0.16em] text-[#6E6A67] mb-3">
                  Sort By
                </p>
                <div className="space-y-2 text-sm">
                  {[
                    { id: "featured", label: "Curated" },
                    { id: "price_asc", label: "Price: Low to High" },
                    { id: "price_desc", label: "Price: High to Low" },
                  ].map((opt) => (
                    <label
                      key={opt.id}
                      className="flex items-center gap-2.5 cursor-pointer py-1"
                    >
                      <input
                        type="radio"
                        name="sort"
                        checked={sortBy === opt.id}
                        onChange={() =>
                          setSortBy(
                            opt.id as "featured" | "price_asc" | "price_desc"
                          )
                        }
                        className="accent-[#19110B]"
                      />
                      <span>{opt.label}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>

            <div className="p-6 border-t border-[#E8E6E3] flex gap-3">
              <button
                onClick={resetAllFilters}
                className="flex-1 py-3 rounded-full border border-[#19110B] text-xs cursor-pointer"
              >
                Clear
              </button>
              <button
                onClick={() => setFilterDrawerOpen(false)}
                className="flex-1 py-3 rounded-full bg-[#19110B] text-white text-xs cursor-pointer"
              >
                Show {filtered.length} Watches
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
