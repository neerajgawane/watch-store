export interface MockWatch {
  id: string;
  slug: string;
  name: string;
  brand: string;
  referenceNo: string;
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
}

export const MOCK_WATCHES: MockWatch[] = [
  {
    id: "mock-1",
    slug: "aurelia-automatic-steel-blue-40",
    name: "Aurelia, Automatic, 40mm, Midnight Blue",
    brand: "Rado",
    referenceNo: "CA-2026-001",
    collection: "Gents",
    description:
      "Sculpted brushed stainless steel case with sunray deep navy dial, sapphire exhibition caseback, and 50-hour automatic caliber.",
    pricePaise: 14500000,
    stock: 4,
    movement: "Automatic",
    caseMaterial: "Brushed 316L Steel",
    dialSizeMm: 40,
    strapType: "Integrated Steel Bracelet",
    waterResist: "50m",
    images: ["/watches/steel-blue.jpg", "/watches/steel-silver.jpg"],
  },
  {
    id: "mock-2",
    slug: "vespera-automatic-silver-40",
    name: "Vespera, Automatic, 40mm, Silver Sunray",
    brand: "Fossil",
    referenceNo: "CA-2026-002",
    collection: "Gents",
    description:
      "Brushed stainless steel timepiece featuring a sunray silver-grey dial, integrated bracelet, and exhibition sapphire caseback.",
    pricePaise: 1380000,
    stock: 5,
    movement: "Automatic",
    caseMaterial: "Brushed 316L Steel",
    dialSizeMm: 40,
    strapType: "Integrated Steel Bracelet",
    waterResist: "50m",
    images: ["/watches/steel-silver.jpg", "/watches/steel-blue.jpg"],
  },
  {
    id: "mock-3",
    slug: "solstice-twotone-rose-gold-40",
    name: "Solstice, Automatic, 40mm, Steel & Rose Gold",
    brand: "Tissot",
    referenceNo: "CA-2026-003",
    collection: "Ladies",
    description:
      "Two-tone stainless steel and 18k rose gold timepiece featuring a champagne-silver dial and integrated bi-color bracelet.",
    pricePaise: 4850000,
    stock: 3,
    movement: "Automatic",
    caseMaterial: "Steel & 18k Rose Gold",
    dialSizeMm: 40,
    strapType: "Bi-Color Integrated Bracelet",
    waterResist: "50m",
    images: ["/watches/twotone-gold.jpg", "/watches/rosegold-brown.jpg"],
  },
  {
    id: "mock-4",
    slug: "nocturne-rose-gold-brown-40",
    name: "Nocturne, Automatic, 40mm, Rose Gold",
    brand: "Rado",
    referenceNo: "CA-2026-004",
    collection: "Ladies",
    description:
      "18k rose gold timepiece featuring a deep espresso brown sunburst dial, luminous indices, and integrated gold bracelet.",
    pricePaise: 21000000,
    stock: 2,
    movement: "Automatic",
    caseMaterial: "18k Rose Gold Plated",
    dialSizeMm: 40,
    strapType: "Integrated Rose Gold Bracelet",
    waterResist: "50m",
    images: ["/watches/rosegold-brown.jpg", "/watches/twotone-gold.jpg"],
  },
  {
    id: "mock-5",
    slug: "meridian-chronograph-steel-42",
    name: "Meridian, Chronograph, 42mm, Steel",
    brand: "G-Shock",
    referenceNo: "CA-2026-005",
    collection: "Gents",
    description:
      "Precision chronograph movement housed in brushed stainless steel with domed sapphire crystal and 100m water resistance.",
    pricePaise: 1720000,
    stock: 6,
    movement: "Chronograph",
    caseMaterial: "Brushed 316L Steel",
    dialSizeMm: 42,
    strapType: "Integrated Steel Bracelet",
    waterResist: "100m",
    images: ["/watches/steel-blue.jpg", "/watches/twotone-gold.jpg"],
  },
  {
    id: "mock-6",
    slug: "classique-minimal-quartz-38",
    name: "Classique, Quartz, 38mm, Brushed Steel",
    brand: "Fossil",
    referenceNo: "CA-2026-006",
    collection: "Ladies",
    description:
      "Ultra-thin 6.8mm architectural dress timepiece powered by a high-accuracy Swiss quartz movement.",
    pricePaise: 1180000,
    stock: 8,
    movement: "Quartz",
    caseMaterial: "Polished Stainless Steel",
    dialSizeMm: 38,
    strapType: "Integrated Steel Bracelet",
    waterResist: "50m",
    images: ["/watches/steel-silver.jpg", "/watches/steel-blue.jpg"],
  },
];
