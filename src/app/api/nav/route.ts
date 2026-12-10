import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    const [categories, watches, brands] = await Promise.all([
      prisma.category.findMany({
        where: { isActive: true },
        orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
        select: { id: true, name: true, slug: true },
      }),
      prisma.watch.findMany({
        where: { isActive: true },
        select: { collection: true, brand: true },
      }),
      prisma.brand.findMany({
        where: { isActive: true },
        orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
        select: { id: true, name: true },
      }),
    ]);

    const hierarchy = categories.map((cat) => {
      const catLower = cat.name.toLowerCase();
      const brandSet = new Set<string>();
      watches.forEach((w) => {
        if (w.collection.toLowerCase() === catLower && w.brand) {
          brandSet.add(w.brand);
        }
      });
      return {
        id: cat.id,
        name: cat.name,
        slug: cat.slug,
        brands: Array.from(brandSet).sort((a, b) => a.localeCompare(b)),
      };
    });

    return NextResponse.json({
      hierarchy,
      allBrands: brands.map((b) => b.name),
    });
  } catch {
    if (process.env.NODE_ENV === "production") {
      return NextResponse.json(
        { hierarchy: [], allBrands: [], error: "Navigation unavailable" },
        { status: 503 }
      );
    }
    return NextResponse.json({
      hierarchy: [
        { id: "c1", name: "Men's Watch", slug: "mens-watch", brands: ["Rado", "Fossil", "G-Shock"] },
        { id: "c2", name: "Women's Watch", slug: "womens-watch", brands: ["Rado", "Tissot", "Fossil"] },
        { id: "c3", name: "Couple Watches", slug: "couple-watches", brands: [] },
      ],
      allBrands: ["Rado", "Fossil", "Tissot", "G-Shock"],
    });
  }
}
