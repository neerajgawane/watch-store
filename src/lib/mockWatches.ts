export interface MockWatch {
  id: string;
  slug: string;
  name: string;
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
    referenceNo: "CA-2026-001",
    collection: "Men's",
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
    referenceNo: "CA-2026-002",
    collection: "Men's",
    description:
      "Brushed stainless steel timepiece featuring a sunray silver-grey dial, integrated bracelet, and exhibition sapphire caseback.",
    pricePaise: 13800000,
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
    referenceNo: "CA-2026-003",
    collection: "Women's",
    description:
      "Two-tone stainless steel and 18k rose gold timepiece featuring a champagne-silver dial and integrated bi-color bracelet.",
    pricePaise: 18500000,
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
    referenceNo: "CA-2026-004",
    collection: "Women's",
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
    referenceNo: "CA-2026-005",
    collection: "Men's",
    description:
      "Precision chronograph movement housed in brushed stainless steel with domed sapphire crystal and 100m water resistance.",
    pricePaise: 17200000,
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
    referenceNo: "CA-2026-006",
    collection: "Women's",
    description:
      "Ultra-thin 6.8mm architectural dress timepiece powered by a high-accuracy Swiss quartz movement.",
    pricePaise: 6800000,
    stock: 8,
    movement: "Quartz",
    caseMaterial: "Polished Stainless Steel",
    dialSizeMm: 38,
    strapType: "Integrated Steel Bracelet",
    waterResist: "50m",
    images: ["/watches/steel-silver.jpg", "/watches/steel-blue.jpg"],
  },
];
