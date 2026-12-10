"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Heart } from "lucide-react";
import { formatINR } from "@/lib/format";
import { useCart } from "./CartContext";

export interface WatchCardData {
  id: string;
  slug: string;
  name: string;
  brand: string;
  collection: string;
  movement: string;
  dialSizeMm: number;
  pricePaise: number;
  stock: number;
  images: string[];
}

export function WatchCard({ watch }: { watch: WatchCardData }) {
  const { toggleWishlist, isWishlisted } = useCart();
  const images = watch.images.length > 0 ? watch.images : [""];
  const [imgIdx, setImgIdx] = useState(0);
  const liked = isWishlisted(watch.id);
  const soldOut = watch.stock <= 0;

  const prevImg = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setImgIdx((i) => (i - 1 + images.length) % images.length);
  };

  const nextImg = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setImgIdx((i) => (i + 1) % images.length);
  };

  const toggleLike = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    toggleWishlist({
      watchId: watch.id,
      slug: watch.slug,
      name: watch.name,
      pricePaise: watch.pricePaise,
      image: images[0] || "",
    });
  };

  return (
    <Link
      href={`/watches/${watch.slug}`}
      className="group block bg-white focus:outline-none"
    >
      {/* Studio gradient frame */}
      <div
        className="relative aspect-[4/4.3] w-full overflow-hidden"
        style={{
          background: "linear-gradient(180deg, #E8E7E4 0%, #F4F3F0 100%)",
        }}
      >
        {images[imgIdx] && (
          <img
            src={images[imgIdx]}
            alt={watch.name}
            className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]"
          />
        )}

        {/* Top-right Wishlist Heart with frosted backdrop (visible on any bg) */}
        <button
          type="button"
          onClick={toggleLike}
          aria-label="Save timepiece"
          style={{ position: "absolute", top: "12px", right: "12px" }}
          className="w-7 h-7 rounded-full bg-white/85 backdrop-blur-sm shadow-sm flex items-center justify-center text-[#19110B] hover:bg-white transition-colors cursor-pointer z-10"
        >
          <Heart
            className={`w-3.5 h-3.5 stroke-[1.6] ${
              liked ? "fill-[#19110B] text-[#19110B]" : ""
            }`}
          />
        </button>

        {/* Subtle Sold Out overlay only when out of stock */}
        {soldOut && (
          <span
            style={{ position: "absolute", top: "12px", left: "12px" }}
            className="bg-white/90 backdrop-blur-sm px-2.5 py-1 rounded-full text-[10px] uppercase tracking-[0.14em] text-[#6E6A67] z-10 shadow-sm"
          >
            Sold Out
          </span>
        )}

        {/* Subtle Carousel Arrows: compact on mobile, hover-only on desktop */}
        {images.length > 1 && (
          <>
            <button
              type="button"
              onClick={prevImg}
              aria-label="Previous angle"
              style={{ position: "absolute", left: "6px", top: "50%", transform: "translateY(-50%)" }}
              className="flex md:opacity-0 md:group-hover:opacity-100 transition-opacity w-5 h-5 md:w-7 md:h-7 rounded-full bg-white/65 md:bg-white/85 backdrop-blur-sm items-center justify-center text-[#19110B]/75 hover:text-[#19110B] hover:bg-white cursor-pointer z-10 touch-manipulation"
            >
              <ChevronLeft className="w-2.5 h-2.5 md:w-3.5 md:h-3.5 stroke-[1.75]" />
            </button>
            <button
              type="button"
              onClick={nextImg}
              aria-label="Next angle"
              style={{ position: "absolute", right: "6px", top: "50%", transform: "translateY(-50%)" }}
              className="flex md:opacity-0 md:group-hover:opacity-100 transition-opacity w-5 h-5 md:w-7 md:h-7 rounded-full bg-white/65 md:bg-white/85 backdrop-blur-sm items-center justify-center text-[#19110B]/75 hover:text-[#19110B] hover:bg-white cursor-pointer z-10 touch-manipulation"
            >
              <ChevronRight className="w-2.5 h-2.5 md:w-3.5 md:h-3.5 stroke-[1.75]" />
            </button>
          </>
        )}
      </div>

      {/* LV-style clean white caption strip */}
      <div className="px-3 pt-3 pb-6 sm:px-4 sm:pb-7 bg-white">
        <div className="flex items-center justify-between gap-2 mb-0.5">
          {watch.brand && (
            <p className="text-[10px] uppercase tracking-[0.16em] text-[#8A8580]">
              {watch.brand}
            </p>
          )}
          {!soldOut && watch.stock <= 2 && (
            <p className="text-[10px] text-[#6E6A67] tracking-wide">
              {watch.stock} Left
            </p>
          )}
        </div>
        <h3 className="text-[12px] sm:text-[13px] font-normal text-[#19110B] leading-snug line-clamp-2 group-hover:underline underline-offset-4">
          {watch.name}
        </h3>
        <p className="text-[12px] sm:text-[13px] text-[#6E6A67] mt-1 font-normal">
          {formatINR(watch.pricePaise)}
        </p>
      </div>
    </Link>
  );
}
