import type { MetadataRoute } from "next";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${baseUrl}/`, changeFrequency: "daily", priority: 1 },
    { url: `${baseUrl}/policies/privacy`, changeFrequency: "monthly", priority: 0.3 },
    { url: `${baseUrl}/policies/terms`, changeFrequency: "monthly", priority: 0.3 },
    { url: `${baseUrl}/policies/shipping-refund`, changeFrequency: "monthly", priority: 0.3 },
  ];

  try {
    const watches = await prisma.watch.findMany({
      where: { isActive: true },
      select: { slug: true, updatedAt: true },
    });
    const watchRoutes: MetadataRoute.Sitemap = watches.map((w) => ({
      url: `${baseUrl}/watches/${w.slug}`,
      lastModified: w.updatedAt,
      changeFrequency: "weekly",
      priority: 0.8,
    }));
    return [...staticRoutes, ...watchRoutes];
  } catch {
    return staticRoutes;
  }
}
