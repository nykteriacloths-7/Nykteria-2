import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COLLECTION_PRODUCTS,
  FEATURED_PRODUCT,
  formatPriceInr,
  formatSpecSummary,
  getAvailableProductImageViews,
  normalizeProductImages,
} from './collection';

test('formatPriceInr renders clean integer INR strings', () => {
  assert.equal(formatPriceInr(899), '₹899');
  assert.equal(formatPriceInr(1299), '₹1,299');
});

test('formatSpecSummary formats GSM and textile construction', () => {
  assert.equal(
    formatSpecSummary(COLLECTION_PRODUCTS[0]),
    '320 GSM · Compact Single-Jersey Knit',
  );
  assert.equal(
    formatSpecSummary(FEATURED_PRODUCT),
    '520 GSM · High-Density French Terry Fleece',
  );
});

test('getAvailableProductImageViews returns only non-empty views preserving front first', () => {
  const frontOnly = getAvailableProductImageViews({
    imageSrc: '/uploads/front.png',
    images: { front: '/uploads/front.png', back: null, side: null },
  });
  assert.deepEqual(frontOnly, [
    { key: 'front', label: 'Front', src: '/uploads/front.png' },
  ]);

  const threeViews = getAvailableProductImageViews({
    imageSrc: '/uploads/front.png',
    images: {
      front: '/uploads/front.png',
      back: '/uploads/back.png',
      side: '/uploads/side.png',
    },
  });
  assert.deepEqual(threeViews, [
    { key: 'front', label: 'Front', src: '/uploads/front.png' },
    { key: 'back', label: 'Back', src: '/uploads/back.png' },
    { key: 'side', label: 'Side', src: '/uploads/side.png' },
  ]);
});

test('normalizeProductImages falls back cleanly to imageSrc when images missing', () => {
  assert.deepEqual(
    normalizeProductImages({ imageSrc: '/src/assets/images/demo.jpg' }),
    { front: '/src/assets/images/demo.jpg', back: null, side: null },
  );
});
