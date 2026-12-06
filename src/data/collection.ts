export type ProductCategory =
  | 'all'
  | 'tops'
  | 'outerwear'
  | 'bottoms'
  | 'accessories';

export type ProductStatus = 'Available' | 'Coming Soon' | 'Draft' | 'Archived';

export type ProductImageViewKey = 'front' | 'back' | 'side';

export interface ProductImageViews {
  front: string;
  back: string | null;
  side: string | null;
}

export interface ArchiveProduct {
  id: string;
  sortOrder?: number;
  index: string;
  name: string;
  category: Exclude<ProductCategory, 'all'>;
  categoryLabel: string;
  edition: string;
  priceInr: number;
  fabricWeightGsm: number;
  composition: string;
  weaveStructure: string;
  silhouetteNote: string;
  imageSrc: string;
  images: ProductImageViews;
  imageAlt: string;
  sizes: string[];
  status: ProductStatus;
  stockCount?: number;
  isFeatured?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface ProductGalleryView {
  key: ProductImageViewKey;
  label: string;
  src: string;
}

export const COLLECTION_PRODUCTS: readonly ArchiveProduct[] = [
  {
    id: 'nykt-tee-01',
    sortOrder: 1,
    index: '01',
    name: 'NYKTERIA Oversized T-shirt',
    category: 'tops',
    categoryLabel: 'Heavyweight Jersey',
    edition: 'Chapter I · Drop 01',
    priceInr: 899,
    fabricWeightGsm: 320,
    composition: '100% Combed Ring-Spun Cotton',
    weaveStructure: 'Compact Single-Jersey Knit',
    silhouetteNote:
      'Architectural boxy cut with dropped shoulders, dense ribbed collar binding, and deep matte carbon dye engineered to hold structure.',
    imageSrc: '/src/assets/images/nykteria_study_layering_1796487401107.jpg',
    images: {
      front: '/src/assets/images/nykteria_study_layering_1796487401107.jpg',
      back: null,
      side: null,
    },
    imageAlt:
      'NYKTERIA Oversized T-shirt heavyweight matte-black cotton textile drape in dark studio lighting',
    sizes: ['S', 'M', 'L', 'XL'],
    status: 'Available',
    stockCount: 25,
    isFeatured: false,
  },
  {
    id: 'nykt-hoodie-02',
    sortOrder: 2,
    index: '02',
    name: 'Fallen Angel — Dark Discipline Hoodie',
    category: 'outerwear',
    categoryLabel: 'Heavyweight Fleece',
    edition: 'Chapter I · Flagship',
    priceInr: 999,
    fabricWeightGsm: 520,
    composition: '100% Double-Faced Combed Cotton',
    weaveStructure: 'High-Density French Terry Fleece',
    silhouetteNote:
      'Sculpted oversized silhouette in heavyweight matte-black cotton with double-lined storm hood, structured shoulder drape, and clean tonal finish.',
    imageSrc: '/src/assets/images/nykteria_featured_silhouette_1796487400384.jpg',
    images: {
      front: '/src/assets/images/nykteria_featured_silhouette_1796487400384.jpg',
      back: null,
      side: null,
    },
    imageAlt:
      'Fallen Angel — Dark Discipline Hoodie in matte-black heavyweight cotton photographed in a dark studio',
    sizes: ['S', 'M', 'L', 'XL'],
    status: 'Available',
    stockCount: 25,
    isFeatured: true,
  },
];

export const FEATURED_PRODUCT: ArchiveProduct = COLLECTION_PRODUCTS[1];

export function formatPriceInr(priceInr: number): string {
  const safe = Number.isFinite(priceInr) ? Math.max(0, Math.round(priceInr)) : 0;
  return `₹${safe.toLocaleString('en-IN')}`;
}

export function formatSpecSummary(
  product: Pick<ArchiveProduct, 'fabricWeightGsm' | 'weaveStructure'>,
): string {
  return `${product.fabricWeightGsm} GSM · ${product.weaveStructure}`;
}

export function normalizeProductImages(
  product: Pick<ArchiveProduct, 'imageSrc'> & {
    images?: Partial<ProductImageViews> | null;
  },
): ProductImageViews {
  const front =
    (typeof product.images?.front === 'string' && product.images.front.trim()) ||
    product.imageSrc;
  const back =
    typeof product.images?.back === 'string' && product.images.back.trim()
      ? product.images.back.trim()
      : null;
  const side =
    typeof product.images?.side === 'string' && product.images.side.trim()
      ? product.images.side.trim()
      : null;
  return { front, back, side };
}

export function getAvailableProductImageViews(
  product: Pick<ArchiveProduct, 'imageSrc'> & {
    images?: Partial<ProductImageViews> | null;
  },
): ProductGalleryView[] {
  const normalized = normalizeProductImages(product);
  const views: ProductGalleryView[] = [
    { key: 'front', label: 'Front', src: normalized.front },
  ];
  if (normalized.back) {
    views.push({ key: 'back', label: 'Back', src: normalized.back });
  }
  if (normalized.side) {
    views.push({ key: 'side', label: 'Side', src: normalized.side });
  }
  return views;
}
