import {
  ArchiveProduct,
  normalizeProductImages,
  ProductCategory,
  ProductImageViews,
  ProductStatus,
} from './collection';

export interface AdminProductPayload {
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
  stockCount: number;
  isFeatured: boolean;
}

export interface AuthStatusResponse {
  needsSetup: boolean;
  envPasscodeConfigured: boolean;
}

export interface OwnerSession {
  token: string;
  expiresAt: number;
  email: string;
}

export interface OrderLineSnapshot {
  id: number;
  orderId: string;
  productId: string | null;
  productName: string;
  productImageSrc: string;
  selectedSize: string;
  quantity: number;
  unitPriceInr: number;
  lineTotalInr: number;
}

export interface OrderRecord {
  id: string;
  isTestOrder: boolean;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  deliveryAddress: string;
  paymentMethod: string;
  paymentStatus: string;
  totalInr: number;
  emailStatus: 'pending' | 'sent' | 'failed' | 'unconfigured';
  emailProviderId: string | null;
  emailError: string | null;
  emailAttempts: number;
  emailSentAt: string | null;
  createdAt: string;
  items: OrderLineSnapshot[];
}

export interface PlaceOrderPayload {
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  deliveryAddress: string;
  paymentMethod: 'COD' | 'Studio Dispatch' | 'Test Mode';
  isTestOrder: boolean;
  items: Array<{ productId: string; size: string; quantity: number }>;
}

export interface PlaceOrderResponse {
  order: {
    id: string;
    isTestOrder: boolean;
    customerName: string;
    customerEmail: string;
    paymentMethod: string;
    paymentStatus: string;
    totalInr: number;
    emailStatus: string;
    createdAt: string;
    items: OrderLineSnapshot[];
  };
  emailNotification: {
    status: string;
    message: string;
  };
}

export interface EmailDiagnostics {
  apiKeyConfigured: boolean;
  recipientConfigured: boolean;
  fromAddress: string;
  usingCustomDomain: boolean;
}

export interface EmailSendResult {
  status: string;
  message: string;
  providerId?: string | null;
  error?: string | null;
}

function hydrateClientProduct(raw: ArchiveProduct): ArchiveProduct {
  const images = normalizeProductImages(raw);
  return {
    ...raw,
    imageSrc: images.front,
    images,
  };
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const text = await res.text();
  let parsed: Record<string, unknown> = {};
  if (text) {
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      throw new Error(`Unexpected response from server (${res.status}).`);
    }
  }
  if (!res.ok) {
    const msg =
      typeof parsed.error === 'string' && parsed.error.trim().length > 0
        ? parsed.error
        : `Request failed with status ${res.status}.`;
    throw new Error(msg);
  }
  return parsed as unknown as T;
}

function authHeaders(token: string): HeadersInit {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

export async function fetchPublicProducts(): Promise<ArchiveProduct[]> {
  const data = await requestJson<{ products: ArchiveProduct[] }>('/api/products');
  return Array.isArray(data.products)
    ? data.products.map(hydrateClientProduct)
    : [];
}

export async function placeStoreOrder(
  payload: PlaceOrderPayload,
): Promise<PlaceOrderResponse> {
  return requestJson<PlaceOrderResponse>('/api/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

export async function fetchAuthStatus(): Promise<AuthStatusResponse> {
  return requestJson<AuthStatusResponse>('/api/admin/auth-status');
}

export async function setupOwnerAccount(
  email: string,
  password: string,
): Promise<OwnerSession> {
  return requestJson<OwnerSession>('/api/admin/setup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
}

export async function loginOwnerAccount(
  email: string,
  password: string,
): Promise<OwnerSession> {
  return requestJson<OwnerSession>('/api/admin/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
}

export async function logoutOwnerAccount(token: string): Promise<void> {
  await requestJson<{ ok: boolean }>('/api/admin/logout', {
    method: 'POST',
    headers: authHeaders(token),
  });
}

export async function fetchAdminProducts(
  token: string,
): Promise<ArchiveProduct[]> {
  const data = await requestJson<{ products: ArchiveProduct[] }>(
    '/api/admin/products',
    {
      headers: { Authorization: `Bearer ${token}` },
    },
  );
  return Array.isArray(data.products)
    ? data.products.map(hydrateClientProduct)
    : [];
}

export async function createAdminProduct(
  token: string,
  payload: AdminProductPayload,
): Promise<ArchiveProduct> {
  const normalizedImages = normalizeProductImages(payload);
  const data = await requestJson<{ product: ArchiveProduct }>(
    '/api/admin/products',
    {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({
        ...payload,
        imageSrc: normalizedImages.front,
        images: normalizedImages,
      }),
    },
  );
  return hydrateClientProduct(data.product);
}

export async function updateAdminProduct(
  token: string,
  id: string,
  payload: AdminProductPayload,
): Promise<ArchiveProduct> {
  const normalizedImages = normalizeProductImages(payload);
  const data = await requestJson<{ product: ArchiveProduct }>(
    `/api/admin/products/${encodeURIComponent(id)}`,
    {
      method: 'PUT',
      headers: authHeaders(token),
      body: JSON.stringify({
        ...payload,
        imageSrc: normalizedImages.front,
        images: normalizedImages,
      }),
    },
  );
  return hydrateClientProduct(data.product);
}

export async function deleteAdminProduct(
  token: string,
  id: string,
): Promise<void> {
  await requestJson<{ ok: boolean }>(
    `/api/admin/products/${encodeURIComponent(id)}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    },
  );
}

export async function uploadAdminImage(
  token: string,
  dataUrl: string,
): Promise<{ url: string; mime: string; sizeBytes: number }> {
  return requestJson<{ url: string; mime: string; sizeBytes: number }>(
    '/api/admin/upload',
    {
      method: 'POST',
      headers: authHeaders(token),
      body: JSON.stringify({ dataUrl }),
    },
  );
}

export async function fetchAdminOrders(token: string): Promise<OrderRecord[]> {
  const data = await requestJson<{ orders: OrderRecord[] }>('/api/admin/orders', {
    headers: { Authorization: `Bearer ${token}` },
  });
  return Array.isArray(data.orders) ? data.orders : [];
}

export async function retryOrderEmail(
  token: string,
  orderId: string,
): Promise<{ order: OrderRecord; emailNotification: EmailSendResult }> {
  return requestJson<{ order: OrderRecord; emailNotification: EmailSendResult }>(
    `/api/admin/orders/${encodeURIComponent(orderId)}/retry-email`,
    {
      method: 'POST',
      headers: authHeaders(token),
    },
  );
}

export async function fetchEmailDiagnostics(
  token: string,
): Promise<EmailDiagnostics> {
  return requestJson<EmailDiagnostics>('/api/admin/email-status', {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function triggerDiagnosticEmail(
  token: string,
): Promise<EmailSendResult> {
  return requestJson<EmailSendResult>('/api/admin/email-test', {
    method: 'POST',
    headers: authHeaders(token),
  });
}
