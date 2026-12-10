import { Suspense } from "react";
import { prisma } from "@/lib/prisma";
import { CatalogClient, BrandCardData } from "@/components/CatalogClient";
import { WatchCardData } from "@/components/WatchCard";
import { MOCK_WATCHES } from "@/lib/mockWatches";

export const dynamic = "force-dynamic";

const MOCK_BRANDS: BrandCardData[] = [
  { id: "b1", name: "Rado", slug: "rado", coverImage: "/watches/steel-blue.jpg" },
  { id: "b2", name: "Fossil", slug: "fossil", coverImage: "/watches/steel-silver.jpg" },
  { id: "b3", name: "Tissot", slug: "tissot", coverImage: "/watches/twotone-gold.jpg" },
  { id: "b4", name: "G-Shock", slug: "g-shock", coverImage: "/watches/rosegold-brown.jpg" },
];

const DEFAULT_CATEGORIES = [
  "Men's Watch",
  "Women's Watch",
  "Couple Watches",
  "Unisex",
];

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; brand?: string; q?: string }>;
}) {
  const { category, brand, q } = await searchParams;
  let watches: WatchCardData[] = [];
  let brands: BrandCardData[] = [];
  let categories: string[] = [];
  let isPreviewMode = false;
  let dbError = false;
  const isProd = process.env.NODE_ENV === "production";

  try {
    const [dbWatches, dbBrands, dbCategories] = await Promise.all([
      prisma.watch.findMany({
        where: { isActive: true },
        orderBy: [{ displayOrder: "asc" }, { isFeatured: "desc" }, { createdAt: "desc" }],
        select: {
          id: true,
          slug: true,
          name: true,
          brand: true,
          collection: true,
          movement: true,
          dialSizeMm: true,
          pricePaise: true,
          physicalStock: true,
          reservedStock: true,
          images: true,
        },
      }),
      prisma.brand.findMany({
        where: { isActive: true },
        orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
        select: { id: true, name: true, slug: true, coverImage: true },
      }),
      prisma.category.findMany({
        where: { isActive: true },
        orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
        select: { name: true },
      }),
    ]);
    watches = dbWatches.map((w) => ({
      id: w.id,
      slug: w.slug,
      name: w.name,
      brand: w.brand,
      collection: w.collection,
      movement: w.movement,
      dialSizeMm: w.dialSizeMm,
      pricePaise: w.pricePaise,
      stock: Math.max(0, w.physicalStock - w.reservedStock),
      images: w.images,
    }));
    brands = dbBrands;
    categories = dbCategories.map((c) => c.name);
  } catch {
    if (isProd) {
      dbError = true;
    } else {
      isPreviewMode = true;
      watches = MOCK_WATCHES;
      brands = MOCK_BRANDS;
      categories = DEFAULT_CATEGORIES;
    }
  }

  if (!isProd && !isPreviewMode && watches.length === 0) {
    isPreviewMode = true;
    watches = MOCK_WATCHES;
    if (brands.length === 0) brands = MOCK_BRANDS;
    if (categories.length === 0) categories = DEFAULT_CATEGORIES;
  }

  if (categories.length === 0) {
    categories = DEFAULT_CATEGORIES;
  }

  return (
    <div>
      {isPreviewMode && (
        <div className="bg-[#F6F5F3] border-b border-[#E8E6E3] px-5 py-2 text-center text-[11px] tracking-wide text-[#6E6A67]">
          UI Preview Mode — Sample catalog shown. Connect{" "}
          <code className="bg-white px-1 py-0.5 border border-[#E8E6E3]">DATABASE_URL</code>{" "}
          in <code className="bg-white px-1 py-0.5 border border-[#E8E6E3]">.env</code> for live inventory &amp; Razorpay checkout.
        </div>
      )}

      {/* Minimalist Luxury Editorial Header */}
      <section className="px-5 md:px-10 py-7 md:py-10 bg-white border-b border-[#ECEAE6]">
        <div className="max-w-[1440px] mx-auto flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <p className="text-[11px] uppercase tracking-[0.26em] text-[#6E6A67] mb-1.5">
              Horology Collection
            </p>
            <h1 className="font-serif-editorial text-3xl md:text-5xl font-normal text-[#19110B]">
              All Timepieces
            </h1>
          </div>
          <p className="text-xs md:text-sm text-[#6E6A67] max-w-md leading-relaxed">
            Curated multi-brand timepieces, precision automatic and quartz
            calibers, and insured pan-India delivery.
          </p>
        </div>
      </section>

      <div id="catalog">
        {dbError ? (
          <div className="max-w-xl mx-auto px-5 py-20 text-center space-y-3">
            <h2 className="font-serif-editorial text-2xl text-[#19110B]">
              Catalog Temporarily Unavailable
            </h2>
            <p className="text-sm text-[#6E6A67]">
              We are having trouble loading our collection right now. Please refresh in a moment.
            </p>
          </div>
        ) : (
          <Suspense fallback={null}>
            <CatalogClient
              watches={watches}
              brands={brands}
              categories={categories}
              initialCategory={category || "All"}
              initialBrand={brand || "All"}
              initialQuery={q || ""}
            />
          </Suspense>
        )}
      </div>
    </div>
  );
}
