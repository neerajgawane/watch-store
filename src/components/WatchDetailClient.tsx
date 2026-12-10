"use client";

import React, { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck, Truck, Award, ChevronLeft, ChevronRight } from "lucide-react";
import { useCart } from "./CartContext";
import { formatINR } from "@/lib/format";

interface WatchDetailProps {
  watch: {
    id: string;
    slug: string;
    name: string;
    brand?: string;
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
  };
}

export function WatchDetailClient({ watch }: WatchDetailProps) {
  const router = useRouter();
  const { addItem, closeDrawer } = useCart();
  const [activeIdx, setActiveIdx] = useState(0);
  const galleryRef = useRef<HTMLDivElement | null>(null);

  const scrollToSlide = (idx: number) => {
    setActiveIdx(idx);
    if (galleryRef.current) {
      galleryRef.current.scrollTo({
        left: idx * galleryRef.current.clientWidth,
        behavior: "smooth",
      });
    }
  };

  const handleGalleryScroll = () => {
    const el = galleryRef.current;
    if (!el || el.clientWidth === 0) return;
    const idx = Math.round(el.scrollLeft / el.clientWidth);
    if (idx !== activeIdx && idx >= 0 && idx < images.length) {
      setActiveIdx(idx);
    }
  };

  const images =
    watch.images.length > 0
      ? watch.images
      : [
          "https://images.unsplash.com/photo-1523170335258-f5ed11844a49?auto=format&fit=crop&w=1000&q=85",
        ];

  const soldOut = watch.stock <= 0;

  const handleAddToBag = () => {
    if (soldOut) return;
    addItem(
      {
        watchId: watch.id,
        slug: watch.slug,
        name: watch.name,
        pricePaise: watch.pricePaise,
        image: images[0],
        maxStock: watch.stock,
      },
      1
    );
  };

  const handleAcquireNow = () => {
    if (soldOut) return;
    addItem(
      {
        watchId: watch.id,
        slug: watch.slug,
        name: watch.name,
        pricePaise: watch.pricePaise,
        image: images[0],
        maxStock: watch.stock,
      },
      1
    );
    closeDrawer();
    router.push("/checkout");
  };

  return (
    <div className="max-w-[1320px] mx-auto px-4 sm:px-6 md:px-10 pt-6 pb-24 md:py-16">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-16">
        {/* Left: Swipeable Studio Gallery */}
        <div className="lg:col-span-7 space-y-4">
          <div className="relative group aspect-[4/5] w-full bg-[#F6F5F3] overflow-hidden">
            <div
              ref={galleryRef}
              onScroll={handleGalleryScroll}
              className="flex w-full h-full overflow-x-auto snap-x snap-mandatory scroll-smooth no-scrollbar"
              style={{ scrollbarWidth: "none", msOverflowStyle: "none" }}
            >
              {images.map((img, i) => (
                <div
                  key={i}
                  className="w-full h-full shrink-0 snap-center"
                >
                  <img
                    src={img}
                    alt={`${watch.name} view ${i + 1}`}
                    className="w-full h-full object-cover select-none"
                    draggable={false}
                  />
                </div>
              ))}
            </div>

            {/* Desktop hover arrows */}
            {images.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    scrollToSlide((activeIdx - 1 + images.length) % images.length)
                  }
                  aria-label="Previous image"
                  style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)" }}
                  className="hidden md:flex opacity-0 group-hover:opacity-100 transition-opacity w-8 h-8 rounded-full bg-white/85 backdrop-blur-sm items-center justify-center text-[#19110B] hover:bg-white cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4 stroke-[1.75]" />
                </button>
                <button
                  type="button"
                  onClick={() => scrollToSlide((activeIdx + 1) % images.length)}
                  aria-label="Next image"
                  style={{ position: "absolute", right: "12px", top: "50%", transform: "translateY(-50%)" }}
                  className="hidden md:flex opacity-0 group-hover:opacity-100 transition-opacity w-8 h-8 rounded-full bg-white/85 backdrop-blur-sm items-center justify-center text-[#19110B] hover:bg-white cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4 stroke-[1.75]" />
                </button>

                {/* Minimalist Dot Indicators */}
                <div
                  style={{
                    position: "absolute",
                    bottom: "14px",
                    left: 0,
                    right: 0,
                    display: "flex",
                    justifyContent: "center",
                    gap: "6px",
                    pointerEvents: "none",
                  }}
                >
                  {images.map((_, i) => (
                    <span
                      key={i}
                      className={`h-1.5 rounded-full transition-all ${
                        activeIdx === i
                          ? "w-4 bg-[#19110B]"
                          : "w-1.5 bg-[#19110B]/30"
                      }`}
                    />
                  ))}
                </div>
              </>
            )}
          </div>

          {images.length > 1 && (
            <div className="grid grid-cols-4 gap-3">
              {images.map((img, i) => (
                <button
                  key={i}
                  onClick={() => scrollToSlide(i)}
                  className={`aspect-square bg-[#F6F5F3] overflow-hidden border transition-colors cursor-pointer ${
                    activeIdx === i ? "border-[#19110B]" : "border-transparent"
                  }`}
                >
                  <img
                    src={img}
                    alt={`${watch.name} view ${i + 1}`}
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Right: Details & Acquisition */}
        <div className="lg:col-span-5 flex flex-col justify-start lg:sticky lg:top-24 lg:self-start space-y-7">
          <div>
            <p className="text-[11px] uppercase tracking-[0.22em] text-[#6E6A67]">
              {watch.brand ? `${watch.brand} · ` : ""}
              {watch.collection}
              {watch.referenceNo ? ` · Ref. ${watch.referenceNo}` : ""}
            </p>
            <h1 className="font-serif-editorial text-3xl md:text-4xl text-[#19110B] mt-2">
              {watch.name}
            </h1>
            <p className="text-xl text-[#19110B] mt-3 font-normal">
              {formatINR(watch.pricePaise)}
            </p>
            <p className="text-[11px] text-[#6E6A67] mt-1">
              Inclusive of all taxes · {soldOut ? "Currently Sold Out" : `${watch.stock} available in boutique`}
            </p>
          </div>

          <p className="text-sm text-[#4A4643] leading-relaxed">
            {watch.description}
          </p>

          {/* Action Buttons */}
          <div className="space-y-3 pt-1">
            <button
              onClick={handleAcquireNow}
              disabled={soldOut}
              className="w-full py-4 bg-[#19110B] text-white text-[11px] uppercase tracking-[0.22em] hover:bg-black transition-colors disabled:bg-[#C9C6C3] disabled:cursor-not-allowed cursor-pointer"
            >
              {soldOut ? "Sold Out" : "Buy Now"}
            </button>
            <button
              onClick={handleAddToBag}
              disabled={soldOut}
              className="w-full py-4 border border-[#19110B] text-[#19110B] text-[11px] uppercase tracking-[0.22em] hover:bg-[#F6F5F3] transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              Add to Bag
            </button>
          </div>

          {/* Technical Specifications */}
          <div className="border-t border-[#E8E6E3] pt-6">
            <h2 className="text-[11px] uppercase tracking-[0.2em] font-medium mb-4">
              Specifications
            </h2>
            <dl className="divide-y divide-[#F0EEEB] text-xs">
              <div className="py-3 flex justify-between">
                <dt className="text-[#6E6A67]">Movement</dt>
                <dd className="text-[#19110B]">{watch.movement}</dd>
              </div>
              <div className="py-3 flex justify-between">
                <dt className="text-[#6E6A67]">Case Material</dt>
                <dd className="text-[#19110B]">{watch.caseMaterial}</dd>
              </div>
              <div className="py-3 flex justify-between">
                <dt className="text-[#6E6A67]">Diameter</dt>
                <dd className="text-[#19110B]">{watch.dialSizeMm} mm</dd>
              </div>
              <div className="py-3 flex justify-between">
                <dt className="text-[#6E6A67]">Strap</dt>
                <dd className="text-[#19110B]">{watch.strapType}</dd>
              </div>
              <div className="py-3 flex justify-between">
                <dt className="text-[#6E6A67]">Water Resistance</dt>
                <dd className="text-[#19110B]">{watch.waterResist}</dd>
              </div>
            </dl>
          </div>

          {/* Assurances */}
          <div className="grid grid-cols-3 gap-3 pt-2 border-t border-[#E8E6E3] text-[11px] text-[#6E6A67]">
            <div className="flex flex-col items-center text-center gap-1.5 py-2">
              <ShieldCheck className="w-4 h-4 stroke-[1.5] text-[#19110B]" />
              <span>Razorpay Verified</span>
            </div>
            <div className="flex flex-col items-center text-center gap-1.5 py-2">
              <Truck className="w-4 h-4 stroke-[1.5] text-[#19110B]" />
              <span>Insured Delivery</span>
            </div>
            <div className="flex flex-col items-center text-center gap-1.5 py-2">
              <Award className="w-4 h-4 stroke-[1.5] text-[#19110B]" />
              <span>Authentic Guarantee</span>
            </div>
          </div>
        </div>
      </div>

      {/* Sticky Mobile Bottom Purchase Bar */}
      <div className="fixed bottom-0 inset-x-0 z-30 md:hidden bg-white/95 backdrop-blur-md border-t border-[#E8E6E3] px-4 py-3 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs text-[#19110B] truncate font-medium">
            {watch.name}
          </p>
          <p className="text-xs text-[#6E6A67]">
            {formatINR(watch.pricePaise)}
          </p>
        </div>
        <button
          onClick={handleAcquireNow}
          disabled={soldOut}
          className="px-5 py-2.5 bg-[#19110B] text-white text-[11px] uppercase tracking-[0.18em] shrink-0 disabled:bg-[#C9C6C3]"
        >
          {soldOut ? "Sold Out" : "Buy Now"}
        </button>
      </div>
    </div>
  );
}
