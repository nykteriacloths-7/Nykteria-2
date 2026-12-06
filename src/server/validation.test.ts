import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeVerifiedOrderTotals,
  detectImageMagicMime,
  resolvePaymentStatus,
  sanitizeImageUrl,
  validateOrderInput,
  validateProductInput,
  type ProductRecord,
} from './validation.ts';

function makeProduct(overrides: Partial<ProductRecord> = {}): ProductRecord {
  return {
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
    silhouetteNote: 'Sculpted oversized silhouette in heavyweight matte-black cotton.',
    imageSrc: '/src/assets/images/nykteria_featured_silhouette_1796487400384.jpg',
    images: {
      front: '/src/assets/images/nykteria_featured_silhouette_1796487400384.jpg',
      back: null,
      side: null,
    },
    imageAlt: 'Fallen Angel Hoodie',
    sizes: ['S', 'M', 'L', 'XL'],
    status: 'Available',
    stockCount: 10,
    isFeatured: true,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

test('sanitizeImageUrl allows asset paths, uploads, and HTTPS while blocking dangerous schemes', () => {
  assert.equal(sanitizeImageUrl('/uploads/abc.png'), '/uploads/abc.png');
  assert.equal(
    sanitizeImageUrl('/src/assets/images/photo.jpg'),
    '/src/assets/images/photo.jpg',
  );
  assert.equal(sanitizeImageUrl('https://cdn.example.com/a.webp'), 'https://cdn.example.com/a.webp');
  assert.equal(sanitizeImageUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeImageUrl('data:text/html,<script>'), null);
  assert.equal(sanitizeImageUrl('/uploads/../secret.png'), null);
});

test('validateProductInput validates required fields and bounds price/sizes', () => {
  const valid = validateProductInput({
    name: 'Shadow Shell Jacket',
    category: 'outerwear',
    priceInr: 2499,
    silhouetteNote: 'Structured matte-black cotton outer layer.',
    imageSrc: '/uploads/test.png',
    sizes: ['m', 'l'],
    status: 'Coming Soon',
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.deepEqual(valid.data.sizes, ['M', 'L']);
    assert.equal(valid.data.status, 'Coming Soon');
  }

  const invalidPrice = validateProductInput({
    name: 'Bad',
    priceInr: 0,
    silhouetteNote: 'Long enough note',
    imageSrc: '/uploads/test.png',
  });
  assert.equal(invalidPrice.ok, false);
});

test('computeVerifiedOrderTotals rejects Coming Soon products and computes authoritative totals', () => {
  const tee = makeProduct({ id: 'nykt-tee-01', name: 'NYKTERIA Oversized T-shirt', priceInr: 899 });
  const comingSoon = makeProduct({
    id: 'nykt-soon',
    name: 'Future Drop',
    status: 'Coming Soon',
    priceInr: 1499,
  });
  const map = new Map<string, ProductRecord>([
    [tee.id, tee],
    [comingSoon.id, comingSoon],
  ]);

  const good = computeVerifiedOrderTotals(
    [{ productId: 'nykt-tee-01', size: 'L', quantity: 2 }],
    map,
  );
  assert.equal(good.ok, true);
  if (good.ok) {
    assert.equal(good.totalInr, 1798);
  }

  const blocked = computeVerifiedOrderTotals(
    [{ productId: 'nykt-soon', size: 'L', quantity: 1 }],
    map,
  );
  assert.equal(blocked.ok, false);
});

test('detectImageMagicMime validates PNG, JPEG, WebP signatures and rejects spoofs', () => {
  const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const jpgSig = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const webpSig = Buffer.from('RIFF\x00\x00\x00\x00WEBP', 'binary');
  const htmlSpoof = Buffer.from('<html><script>alert(1)</script></html>');

  assert.equal(detectImageMagicMime(pngSig)?.mime, 'image/png');
  assert.equal(detectImageMagicMime(jpgSig)?.mime, 'image/jpeg');
  assert.equal(detectImageMagicMime(webpSig)?.mime, 'image/webp');
  assert.equal(detectImageMagicMime(htmlSpoof), null);
});

test('resolvePaymentStatus never falsely marks unverified orders as Paid', () => {
  assert.equal(resolvePaymentStatus('COD', false), 'Unpaid — Cash on Delivery');
  assert.equal(resolvePaymentStatus('Studio Dispatch', false), 'Pending Dispatch Verification');
  assert.equal(resolvePaymentStatus('COD', true), 'Test Order (No Charge)');
});

test('validateOrderInput enforces customer fields and test mode flag', () => {
  const res = validateOrderInput({
    customerName: 'Aarav Rao',
    customerEmail: 'aarav@example.com',
    customerPhone: '+91 9876543210',
    deliveryAddress: '42 Residency Road, Bengaluru 560001',
    paymentMethod: 'COD',
    isTestOrder: true,
    items: [{ productId: 'nykt-tee-01', size: 'l', quantity: 1 }],
  });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.data.paymentMethod, 'Test Mode');
    assert.equal(res.data.items[0].size, 'L');
  }
});

test('validateProductInput validates front, back, and side image views independently', () => {
  const withViews = validateProductInput({
    name: 'Monolith Jacket',
    category: 'outerwear',
    priceInr: 1899,
    silhouetteNote: 'Heavyweight cotton monolith silhouette jacket.',
    images: {
      front: '/uploads/front-view.png',
      back: '/uploads/back-view.png',
      side: '',
    },
    sizes: ['M', 'L'],
    status: 'Available',
  });
  assert.equal(withViews.ok, true);
  if (withViews.ok) {
    assert.equal(withViews.data.imageSrc, '/uploads/front-view.png');
    assert.deepEqual(withViews.data.images, {
      front: '/uploads/front-view.png',
      back: '/uploads/back-view.png',
      side: null,
    });
  }

  const badBack = validateProductInput({
    name: 'Monolith Jacket',
    category: 'outerwear',
    priceInr: 1899,
    silhouetteNote: 'Heavyweight cotton monolith silhouette jacket.',
    images: {
      front: '/uploads/front-view.png',
      back: 'javascript:alert(1)',
      side: null,
    },
    sizes: ['M', 'L'],
    status: 'Available',
  });
  assert.equal(badBack.ok, false);
});
