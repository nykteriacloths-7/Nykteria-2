export type ProductStatus = 'Available' | 'Coming Soon' | 'Draft' | 'Archived';
export type ProductCategoryKey = 'tops' | 'outerwear' | 'bottoms' | 'accessories';
export type PaymentMethodOption = 'COD' | 'Studio Dispatch' | 'Test Mode';

export interface ProductImageViews {
  front: string;
  back: string | null;
  side: string | null;
}

export interface ProductRecord {
  id: string;
  sortOrder: number;
  index: string;
  name: string;
  category: ProductCategoryKey;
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
  stockCount: number;
  isFeatured: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ProductInput {
  name: string;
  category: ProductCategoryKey;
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
  stockCount: number;
  isFeatured: boolean;
}

export interface OrderItemInput {
  productId: string;
  size: string;
  quantity: number;
}

export interface OrderInput {
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  deliveryAddress: string;
  paymentMethod: PaymentMethodOption;
  isTestOrder: boolean;
  items: OrderItemInput[];
}

export interface VerifiedOrderLine {
  productId: string;
  productName: string;
  productImageSrc: string;
  selectedSize: string;
  quantity: number;
  unitPriceInr: number;
  lineTotalInr: number;
}

const VALID_CATEGORIES = new Set<ProductCategoryKey>([
  'tops',
  'outerwear',
  'bottoms',
  'accessories',
]);

const VALID_STATUSES = new Set<ProductStatus>([
  'Available',
  'Coming Soon',
  'Draft',
  'Archived',
]);

const VALID_PAYMENT_METHODS = new Set<PaymentMethodOption>([
  'COD',
  'Studio Dispatch',
  'Test Mode',
]);

export function sanitizeImageUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 600) return null;
  if (trimmed.startsWith('/src/assets/') || trimmed.startsWith('/uploads/')) {
    if (trimmed.includes('..')) return null;
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function validateProductInput(
  raw: Record<string, unknown>,
): { ok: true; data: ProductInput } | { ok: false; error: string } {
  const name = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (name.length < 2 || name.length > 120) {
    return { ok: false, error: 'Product name must be between 2 and 120 characters.' };
  }

  const category = (typeof raw.category === 'string' ? raw.category.trim() : 'tops') as ProductCategoryKey;
  if (!VALID_CATEGORIES.has(category)) {
    return { ok: false, error: 'Invalid product category.' };
  }

  const categoryLabel =
    typeof raw.categoryLabel === 'string' && raw.categoryLabel.trim().length > 0
      ? raw.categoryLabel.trim().slice(0, 60)
      : category.toUpperCase();

  const edition =
    typeof raw.edition === 'string' && raw.edition.trim().length > 0
      ? raw.edition.trim().slice(0, 80)
      : 'Chapter I · Edition';

  const priceInr = Number(raw.priceInr);
  if (!Number.isInteger(priceInr) || priceInr < 1 || priceInr > 500000) {
    return { ok: false, error: 'Price must be a whole rupee amount between ₹1 and ₹500,000.' };
  }

  const gsmRaw = raw.fabricWeightGsm !== undefined ? Number(raw.fabricWeightGsm) : 320;
  const fabricWeightGsm = Number.isFinite(gsmRaw)
    ? Math.min(1200, Math.max(80, Math.round(gsmRaw)))
    : 320;

  const composition =
    typeof raw.composition === 'string' && raw.composition.trim().length > 0
      ? raw.composition.trim().slice(0, 140)
      : '100% Heavyweight Combed Cotton';

  const weaveStructure =
    typeof raw.weaveStructure === 'string' && raw.weaveStructure.trim().length > 0
      ? raw.weaveStructure.trim().slice(0, 140)
      : 'High-Density Architectural Knit';

  const silhouetteNote =
    typeof raw.silhouetteNote === 'string' ? raw.silhouetteNote.trim() : '';
  if (silhouetteNote.length < 6 || silhouetteNote.length > 600) {
    return {
      ok: false,
      error: 'Product description must be between 6 and 600 characters.',
    };
  }

  const rawImagesObj =
    raw.images && typeof raw.images === 'object'
      ? (raw.images as Record<string, unknown>)
      : null;

  const rawFront =
    rawImagesObj && typeof rawImagesObj.front === 'string'
      ? rawImagesObj.front
      : typeof raw.imageSrc === 'string'
        ? raw.imageSrc
        : '';
  const frontImage = sanitizeImageUrl(rawFront);
  if (!frontImage) {
    return {
      ok: false,
      error: 'Valid uploaded front image path or HTTPS image URL is required.',
    };
  }

  const resolveOptionalView = (
    val: unknown,
    viewLabel: string,
  ): { ok: true; value: string | null } | { ok: false; error: string } => {
    if (val === null || val === undefined) {
      return { ok: true, value: null };
    }
    if (typeof val !== 'string') {
      return { ok: false, error: `Invalid ${viewLabel} view image format.` };
    }
    const trimmed = val.trim();
    if (!trimmed) {
      return { ok: true, value: null };
    }
    const sanitized = sanitizeImageUrl(trimmed);
    if (!sanitized) {
      return {
        ok: false,
        error: `Valid uploaded ${viewLabel} view image path or HTTPS URL is required.`,
      };
    }
    return { ok: true, value: sanitized };
  };

  const backResult = resolveOptionalView(
    rawImagesObj ? rawImagesObj.back : raw.imageBackSrc,
    'back',
  );
  if (!backResult.ok) return backResult;

  const sideResult = resolveOptionalView(
    rawImagesObj ? rawImagesObj.side : raw.imageSideSrc,
    'side',
  );
  if (!sideResult.ok) return sideResult;

  const images: ProductImageViews = {
    front: frontImage,
    back: backResult.value,
    side: sideResult.value,
  };

  const imageAlt =
    typeof raw.imageAlt === 'string' && raw.imageAlt.trim().length > 0
      ? raw.imageAlt.trim().slice(0, 200)
      : `${name} photographed in dark NYKTERIA studio lighting`;

  const rawSizes = Array.isArray(raw.sizes) ? raw.sizes : ['S', 'M', 'L', 'XL'];
  const sizes = Array.from(
    new Set(
      rawSizes
        .filter((s): s is string => typeof s === 'string')
        .map((s) => s.trim().toUpperCase())
        .filter((s) => s.length >= 1 && s.length <= 12),
    ),
  );
  if (sizes.length === 0) {
    return { ok: false, error: 'At least one available size must be selected.' };
  }

  const status = (typeof raw.status === 'string' ? raw.status.trim() : 'Draft') as ProductStatus;
  if (!VALID_STATUSES.has(status)) {
    return { ok: false, error: 'Invalid product status.' };
  }

  const stockRaw = raw.stockCount !== undefined ? Number(raw.stockCount) : 10;
  const stockCount =
    Number.isInteger(stockRaw) && stockRaw >= 0 && stockRaw <= 100000
      ? stockRaw
      : 10;

  const isFeatured = Boolean(raw.isFeatured);

  return {
    ok: true,
    data: {
      name,
      category,
      categoryLabel,
      edition,
      priceInr,
      fabricWeightGsm,
      composition,
      weaveStructure,
      silhouetteNote,
      imageSrc: frontImage,
      images,
      imageAlt,
      sizes,
      status,
      stockCount,
      isFeatured,
    },
  };
}

export function validateOrderInput(
  raw: Record<string, unknown>,
): { ok: true; data: OrderInput } | { ok: false; error: string } {
  const customerName =
    typeof raw.customerName === 'string' ? raw.customerName.trim() : '';
  if (customerName.length < 2 || customerName.length > 100) {
    return { ok: false, error: 'Please enter a valid full name.' };
  }

  const customerEmail =
    typeof raw.customerEmail === 'string' ? raw.customerEmail.trim().toLowerCase() : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(customerEmail) || customerEmail.length > 160) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }

  const customerPhone =
    typeof raw.customerPhone === 'string' ? raw.customerPhone.trim() : '';
  const phoneDigits = customerPhone.replace(/[\s+\-()]/g, '');
  if (!/^\d{7,15}$/.test(phoneDigits)) {
    return { ok: false, error: 'Please enter a valid phone number.' };
  }

  const deliveryAddress =
    typeof raw.deliveryAddress === 'string' ? raw.deliveryAddress.trim() : '';
  if (deliveryAddress.length < 8 || deliveryAddress.length > 400) {
    return { ok: false, error: 'Please enter a complete delivery address.' };
  }

  const isTestOrder = Boolean(raw.isTestOrder);
  const requestedMethod = (typeof raw.paymentMethod === 'string'
    ? raw.paymentMethod.trim()
    : 'COD') as PaymentMethodOption;
  const paymentMethod: PaymentMethodOption = isTestOrder
    ? 'Test Mode'
    : VALID_PAYMENT_METHODS.has(requestedMethod) && requestedMethod !== 'Test Mode'
      ? requestedMethod
      : 'COD';

  if (!Array.isArray(raw.items) || raw.items.length === 0 || raw.items.length > 25) {
    return { ok: false, error: 'Your cart must contain at least 1 item.' };
  }

  const items: OrderItemInput[] = [];
  for (const entry of raw.items) {
    if (!entry || typeof entry !== 'object') {
      return { ok: false, error: 'Invalid cart item format.' };
    }
    const obj = entry as Record<string, unknown>;
    const productId = typeof obj.productId === 'string' ? obj.productId.trim() : '';
    const size = typeof obj.size === 'string' ? obj.size.trim().toUpperCase() : '';
    const quantity = Number(obj.quantity);
    if (!productId || !size || !Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
      return { ok: false, error: 'Each cart item requires a valid product, size, and quantity (1-20).' };
    }
    items.push({ productId, size, quantity });
  }

  return {
    ok: true,
    data: {
      customerName,
      customerEmail,
      customerPhone,
      deliveryAddress,
      paymentMethod,
      isTestOrder,
      items,
    },
  };
}

export function computeVerifiedOrderTotals(
  items: readonly OrderItemInput[],
  productMap: Map<string, ProductRecord>,
): { ok: true; lines: VerifiedOrderLine[]; totalInr: number } | { ok: false; error: string } {
  const lines: VerifiedOrderLine[] = [];
  let totalInr = 0;

  for (const item of items) {
    const product = productMap.get(item.productId);
    if (!product) {
      return { ok: false, error: 'One or more products in your cart are no longer available.' };
    }
    if (product.status !== 'Available') {
      return {
        ok: false,
        error: `"${product.name}" is marked as ${product.status} and cannot be purchased right now.`,
      };
    }
    if (product.stockCount < item.quantity) {
      return {
        ok: false,
        error: `Insufficient stock remaining for "${product.name}".`,
      };
    }
    if (!product.sizes.includes(item.size)) {
      return {
        ok: false,
        error: `Size "${item.size}" is not valid for "${product.name}".`,
      };
    }

    const lineTotalInr = product.priceInr * item.quantity;
    totalInr += lineTotalInr;
    lines.push({
      productId: product.id,
      productName: product.name,
      productImageSrc: product.imageSrc,
      selectedSize: item.size,
      quantity: item.quantity,
      unitPriceInr: product.priceInr,
      lineTotalInr,
    });
  }

  return { ok: true, lines, totalInr };
}

export function detectImageMagicMime(
  buf: Buffer,
): { mime: 'image/jpeg' | 'image/png' | 'image/webp'; ext: '.jpg' | '.png' | '.webp' } | null {
  if (buf.length < 12) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return { mime: 'image/png', ext: '.png' };
  }
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mime: 'image/jpeg', ext: '.jpg' };
  }
  // WebP: RIFF....WEBP
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x42 &&
    buf[11] === 0x50
  ) {
    return { mime: 'image/webp', ext: '.webp' };
  }
  return null;
}

export function resolvePaymentStatus(
  method: PaymentMethodOption,
  isTestOrder: boolean,
): string {
  if (isTestOrder || method === 'Test Mode') {
    return 'Test Order (No Charge)';
  }
  if (method === 'COD') {
    return 'Unpaid — Cash on Delivery';
  }
  return 'Pending Dispatch Verification';
}
