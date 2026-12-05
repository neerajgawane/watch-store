import { prisma } from "@/lib/prisma";
import { CatalogClient } from "@/components/CatalogClient";
import { WatchCardData } from "@/components/WatchCard";
import { MOCK_WATCHES } from "@/lib/mockWatches";

export const dynamic = "force-dynamic";

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string; q?: string }>;
}) {
  const { category, q } = await searchParams;
  let watches: WatchCardData[] = [];
  let isPreviewMode = false;

  try {
    watches = await prisma.watch.findMany({
      where: { isActive: true },
      orderBy: [{ isFeatured: "desc" }, { createdAt: "desc" }],
      select: {
        id: true,
        slug: true,
        name: true,
        collection: true,
        movement: true,
        dialSizeMm: true,
        pricePaise: true,
        stock: true,
        images: true,
      },
    });
  } catch {
    isPreviewMode = true;
    watches = MOCK_WATCHES;
  }

  if (!isPreviewMode && watches.length === 0) {
    isPreviewMode = true;
    watches = MOCK_WATCHES;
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

      <div id="catalog">
        <CatalogClient
          watches={watches}
          initialCategory={category || "All"}
          initialQuery={q || ""}
        />
      </div>
    </div>
  );
}
