import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const adminEmail = "admin@chronoatelier.in";
  const existingAdmin = await prisma.user.findUnique({
    where: { email: adminEmail },
  });

  if (!existingAdmin) {
    const seedPassword = process.env.SEED_ADMIN_PASSWORD || "ChangeMe@2026!";
    const passwordHash = await bcrypt.hash(seedPassword, 12);
    await prisma.user.create({
      data: {
        name: "Store Owner",
        email: adminEmail,
        phone: "9876543210",
        passwordHash,
        loginProvider: "email",
        role: "ADMIN",
      },
    });
    console.log("Created admin user:", adminEmail);
  }

  const sampleWatches = [
    {
      slug: "tambour-automatique-steel-40",
      name: "Aurelia, Automatic, 40mm, Midnight Blue",
      referenceNo: "CA-2026-001",
      collection: "Men's",
      description:
        "Sculpted brushed stainless steel case with sunray deep navy dial, sapphire exhibition caseback, and 50-hour automatic caliber.",
      pricePaise: 14500000,
      physicalStock: 4,
      movement: "Automatic",
      caseMaterial: "Brushed 316L Steel",
      dialSizeMm: 40,
      strapType: "Integrated Steel Bracelet",
      waterResist: "50m",
      images: ["/watches/steel-blue.jpg", "/watches/steel-silver.jpg"],
      isActive: true,
      isFeatured: true,
    },
    {
      slug: "escale-atelier-rose-gold-39",
      name: "Nocturne, Automatic, 40mm, Rose Gold",
      referenceNo: "CA-2026-002",
      collection: "Women's",
      description:
        "18k rose gold timepiece featuring a deep espresso brown sunburst dial, luminous indices, and integrated gold bracelet.",
      pricePaise: 21000000,
      physicalStock: 2,
      movement: "Automatic",
      caseMaterial: "18k Rose Gold Plated",
      dialSizeMm: 40,
      strapType: "Integrated Rose Gold Bracelet",
      waterResist: "50m",
      images: ["/watches/rosegold-brown.jpg", "/watches/twotone-gold.jpg"],
      isActive: true,
      isFeatured: true,
    },
    {
      slug: "voyager-chronograph-obsidian-42",
      name: "Solstice, Automatic, 40mm, Steel & Rose Gold",
      referenceNo: "CA-2026-003",
      collection: "Heritage",
      description:
        "Two-tone stainless steel and 18k rose gold timepiece featuring a champagne-silver dial and integrated bi-color bracelet.",
      pricePaise: 18500000,
      physicalStock: 3,
      movement: "Automatic",
      caseMaterial: "Steel & 18k Rose Gold",
      dialSizeMm: 40,
      strapType: "Bi-Color Integrated Bracelet",
      waterResist: "50m",
      images: ["/watches/twotone-gold.jpg", "/watches/rosegold-brown.jpg"],
      isActive: true,
      isFeatured: true,
    },
    {
      slug: "classique-monochrome-quartz-38",
      name: "Vespera, Automatic, 40mm, Silver Sunray",
      referenceNo: "CA-2026-004",
      collection: "Men's",
      description:
        "Brushed stainless steel timepiece featuring a sunray silver-grey dial, integrated bracelet, and exhibition sapphire caseback.",
      pricePaise: 13800000,
      physicalStock: 5,
      movement: "Automatic",
      caseMaterial: "Brushed 316L Steel",
      dialSizeMm: 40,
      strapType: "Integrated Steel Bracelet",
      waterResist: "50m",
      images: ["/watches/steel-silver.jpg", "/watches/steel-blue.jpg"],
      isActive: true,
      isFeatured: true,
    },
    {
      slug: "gmt-heritage-midnight-41",
      name: "Meridian, Chronograph, 42mm, Steel",
      referenceNo: "CA-2026-005",
      collection: "Men's",
      description:
        "Precision chronograph movement housed in brushed stainless steel with domed sapphire crystal and 100m water resistance.",
      pricePaise: 17200000,
      physicalStock: 6,
      movement: "Chronograph",
      caseMaterial: "Brushed 316L Steel",
      dialSizeMm: 42,
      strapType: "Integrated Steel Bracelet",
      waterResist: "100m",
      images: ["/watches/steel-blue.jpg", "/watches/twotone-gold.jpg"],
      isActive: true,
      isFeatured: false,
    },
    {
      slug: "lumiere-skeleton-silver-40",
      name: "Classique, Quartz, 38mm, Brushed Steel",
      referenceNo: "CA-2026-006",
      collection: "Women's",
      description:
        "Ultra-thin 6.8mm architectural dress timepiece powered by a high-accuracy Swiss quartz movement.",
      pricePaise: 6800000,
      physicalStock: 1,
      movement: "Quartz",
      caseMaterial: "Polished Stainless Steel",
      dialSizeMm: 38,
      strapType: "Integrated Steel Bracelet",
      waterResist: "50m",
      images: ["/watches/steel-silver.jpg", "/watches/rosegold-brown.jpg"],
      isActive: true,
      isFeatured: false,
    },
  ];

  for (const w of sampleWatches) {
    await prisma.watch.upsert({
      where: { slug: w.slug },
      update: {
        name: w.name,
        collection: w.collection,
        description: w.description,
        pricePaise: w.pricePaise,
        physicalStock: w.physicalStock,
        movement: w.movement,
        caseMaterial: w.caseMaterial,
        dialSizeMm: w.dialSizeMm,
        strapType: w.strapType,
        waterResist: w.waterResist,
        images: w.images,
      },
      create: w,
    });
  }

  console.log("Seeded watches:", sampleWatches.length);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
