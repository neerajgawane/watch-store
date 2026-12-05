"use client";

import React, { useEffect, useMemo, useState } from "react";
import { SlidersHorizontal, X, Search } from "lucide-react";
import { WatchCard, WatchCardData } from "./WatchCard";

const MOVEMENTS = [
  "All",
  "Automatic",
  "Quartz",
  "Manual Mechanical",
  "Chronograph",
  "Digital / Smartwatch",
];

export function CatalogClient({
  watches,
  initialCategory = "All",
  initialQuery = "",
}: {
  watches: WatchCardData[];
  initialCategory?: string;
  initialQuery?: string;
}) {
  const [selectedCategory, setSelectedCategory] = useState(initialCategory);
  const [selectedMovement, setSelectedMovement] = useState("All");
  const [sortBy, setSortBy] = useState<"featured" | "price_asc" | "price_desc">(
    "featured"
  );
  const [query, setQuery] = useState(initialQuery);
  const [visibleCount, setVisibleCount] = useState(8);
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false);

  useEffect(() => {
    setSelectedCategory(initialCategory || "All");
  }, [initialCategory]);

  useEffect(() => {
    setQuery(initialQuery || "");
  }, [initialQuery]);

  const categories = useMemo(() => {
    const set = new Set<string>(["All"]);
    watches.forEach((w) => {
      if (w.collection) set.add(w.collection);
    });
    return Array.from(set);
  }, [watches]);

  const filtered = useMemo(() => {
    let list = [...watches];

    if (selectedCategory !== "All") {
      list = list.filter(
        (w) => w.collection.toLowerCase() === selectedCategory.toLowerCase()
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
  }, [watches, selectedCategory, selectedMovement, sortBy, query]);

  const displayed = filtered.slice(0, visibleCount);
  const hasMore = visibleCount < filtered.length;

  const activeFilterLabel =
    selectedCategory !== "All"
      ? ` · ${selectedCategory}`
      : selectedMovement !== "All"
      ? ` · ${selectedMovement}`
      : "";

  return (
    <div className="relative">
      {filtered.length === 0 ? (
        <div className="max-w-[1440px] mx-auto px-5 md:px-10 py-24 text-center border-y border-[#E8E6E3]">
          <p className="text-sm text-[#6E6A67]">
            No timepieces match your current selection.
          </p>
          <button
            onClick={() => {
              setSelectedCategory("All");
              setSelectedMovement("All");
              setQuery("");
            }}
            className="mt-5 px-8 py-3 rounded-full border border-[#19110B] text-xs hover:bg-[#19110B] hover:text-white transition-colors cursor-pointer"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-px bg-[#ECEAE6] border-y border-[#ECEAE6]">
            {displayed.map((watch) => (
              <WatchCard key={watch.id} watch={watch} />
            ))}
          </div>

          {hasMore && (
            <div className="py-12 flex justify-center bg-white">
              <button
                onClick={() => setVisibleCount((c) => c + 8)}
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
                    placeholder="Search watch name..."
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
                  {categories.map((cat) => {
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
                onClick={() => {
                  setSelectedCategory("All");
                  setSelectedMovement("All");
                  setSortBy("featured");
                  setQuery("");
                }}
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
