import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { slugify } from "@/lib/format";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const movement = searchParams.get("movement");
    const collection = searchParams.get("collection");
    const brand = searchParams.get("brand");
    const q = searchParams.get("q")?.trim();
    const sort = searchParams.get("sort");
    const includeInactive = searchParams.get("all") === "true";

    let showAll = false;
    if (includeInactive) {
      try {
        await requireAdmin();
        showAll = true;
      } catch {
        showAll = false;
      }
    }

    const where: Record<string, unknown> = {};
    if (!showAll) where.isActive = true;
    if (movement && movement !== "All") where.movement = movement;
    if (collection && collection !== "All") where.collection = collection;
    if (brand && brand !== "All") where.brand = brand;
    if (q) {
      where.OR = [
        { name: { contains: q, mode: "insensitive" } },
        { brand: { contains: q, mode: "insensitive" } },
        { description: { contains: q, mode: "insensitive" } },
        { referenceNo: { contains: q, mode: "insensitive" } },
      ];
    }

    const orderBy =
      sort === "price_asc"
        ? [{ pricePaise: "asc" as const }]
        : sort === "price_desc"
        ? [{ pricePaise: "desc" as const }]
        : [{ displayOrder: "asc" as const }, { createdAt: "desc" as const }];

    const dbWatches = await prisma.watch.findMany({ where, orderBy });
    const watches = dbWatches.map((w) => ({
      ...w,
      stock: Math.max(0, w.physicalStock - w.reservedStock),
    }));
    return NextResponse.json({ watches });
  } catch (err) {
    console.error("GET /api/watches error:", err);
    return NextResponse.json(
      { error: "Failed to load watches." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const admin = await requireAdmin();
    const body = await req.json();

    const name = String(body.name || "").trim();
    const description = String(body.description || "").trim();
    const priceRupees = Number(body.priceRupees);
    const stock = Number(body.physicalStock ?? body.stock ?? 1);
    const images: string[] = Array.isArray(body.images)
      ? body.images.map((u: unknown) => String(u).trim()).filter(Boolean)
      : [];

    if (!name || !description || !Number.isFinite(priceRupees) || priceRupees <= 0) {
      return NextResponse.json(
        { error: "Valid name, description, and positive price are required." },
        { status: 400 }
      );
    }

    const baseSlug = slugify(name) || "timepiece";
    const slug = `${baseSlug}-${Date.now().toString(36)}`;
    const pricePaise = Math.round(priceRupees * 100);

    const maxOrder = await prisma.watch.aggregate({ _max: { displayOrder: true } });
    const nextOrder = (maxOrder._max.displayOrder ?? 0) + 1;

    const watch = await prisma.watch.create({
      data: {
        slug,
        name,
        brand: String(body.brand || "RS Signature").trim(),
        referenceNo: body.referenceNo ? String(body.referenceNo).trim() : null,
        collection: String(body.collection || "Gents").trim(),
        description,
        pricePaise,
        physicalStock: Math.max(0, Math.floor(stock)),
        reservedStock: 0,
        movement: String(body.movement || "Quartz").trim(),
        caseMaterial: String(body.caseMaterial || "Stainless Steel").trim(),
        dialSizeMm: Number(body.dialSizeMm || 40),
        strapType: String(body.strapType || "Leather").trim(),
        waterResist: String(body.waterResist || "50m").trim(),
        displayOrder: body.displayOrder !== undefined ? Number(body.displayOrder) : nextOrder,
        images:
          images.length > 0
            ? images
            : [
                "https://images.unsplash.com/photo-1523170335258-f5ed11844a49?auto=format&fit=crop&w=1000&q=85",
              ],
        isActive: body.isActive !== false,
        isFeatured: Boolean(body.isFeatured),
      },
    });

    await prisma.auditLog.create({
      data: {
        actorId: admin.userId,
        action: "WATCH_CREATED",
        entityType: "Watch",
        entityId: watch.id,
        metadata: {
          name: watch.name,
          pricePaise: watch.pricePaise,
          physicalStock: watch.physicalStock,
          reservedStock: watch.reservedStock,
        },
      },
    });

    return NextResponse.json(
      {
        watch: {
          ...watch,
          stock: Math.max(0, watch.physicalStock - watch.reservedStock),
        },
      },
      { status: 201 }
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg === "UNAUTHORIZED") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (msg === "FORBIDDEN") {
      return NextResponse.json({ error: "Admin access required" }, { status: 403 });
    }
    console.error("POST /api/watches error:", err);
    return NextResponse.json(
      { error: "Failed to create watch." },
      { status: 500 }
    );
  }
}
