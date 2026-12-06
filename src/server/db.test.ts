import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  createProduct,
  getDb,
  getProductById,
  listPublicProducts,
  updateProduct,
} from './db.ts';
import { validateProductInput } from './validation.ts';

test('getDb safely migrates legacy products table and preserves existing rows + 3-view edits', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nykteria-db-test-'));
  const dbPath = path.join(tmpDir, 'test.db');

  try {
    // Seed a legacy schema without image_back_src / image_side_src
    const legacy = new DatabaseSync(dbPath);
    legacy.exec(`
      CREATE TABLE products (
        id TEXT PRIMARY KEY,
        sort_order INTEGER NOT NULL,
        item_index TEXT NOT NULL,
        name TEXT NOT NULL,
        category TEXT NOT NULL,
        category_label TEXT NOT NULL,
        edition TEXT NOT NULL,
        price_inr INTEGER NOT NULL,
        fabric_weight_gsm INTEGER NOT NULL,
        composition TEXT NOT NULL,
        weave_structure TEXT NOT NULL,
        silhouette_note TEXT NOT NULL,
        image_src TEXT NOT NULL,
        image_alt TEXT NOT NULL,
        sizes_json TEXT NOT NULL,
        status TEXT NOT NULL,
        stock_count INTEGER NOT NULL DEFAULT 10,
        is_featured INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      INSERT INTO products VALUES (
        'legacy-hoodie', 1, '01', 'Legacy Hoodie', 'outerwear', 'Fleece',
        'Chapter I', 999, 520, '100% Cotton', 'French Terry',
        'Heavyweight matte-black cotton hoodie silhouette.',
        '/src/assets/images/nykteria_featured_silhouette_1796487400384.jpg',
        'Legacy Hoodie', '["S","M","L","XL"]', 'Available', 12, 1,
        '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z'
      );
    `);
    legacy.close();

    const db = getDb(dbPath);

    // Existing row preserved cleanly with default null back/side
    const existing = getProductById('legacy-hoodie', db);
    assert.ok(existing);
    assert.equal(existing.images.front, '/src/assets/images/nykteria_featured_silhouette_1796487400384.jpg');
    assert.equal(existing.images.back, null);
    assert.equal(existing.images.side, null);

    // Create product with 3 views
    const createdInput = validateProductInput({
      name: 'Armored Shell',
      category: 'outerwear',
      priceInr: 1799,
      silhouetteNote: 'Sculpted dark-discipline heavyweight shell layer.',
      images: {
        front: '/uploads/front-1.png',
        back: '/uploads/back-1.png',
        side: '/uploads/side-1.png',
      },
      sizes: ['M', 'L'],
      status: 'Available',
    });
    assert.equal(createdInput.ok, true);
    if (!createdInput.ok) return;

    const created = createProduct(createdInput.data, db);
    assert.deepEqual(created.images, {
      front: '/uploads/front-1.png',
      back: '/uploads/back-1.png',
      side: '/uploads/side-1.png',
    });

    // Partial update: replace ONLY back image; front and side must stay unchanged
    const editBackOnly = validateProductInput({
      ...created,
      images: {
        ...created.images,
        back: '/uploads/back-2.png',
      },
    });
    assert.equal(editBackOnly.ok, true);
    if (!editBackOnly.ok) return;

    const updatedBack = updateProduct(created.id, editBackOnly.data, db);
    assert.ok(updatedBack);
    assert.deepEqual(updatedBack.images, {
      front: '/uploads/front-1.png',
      back: '/uploads/back-2.png',
      side: '/uploads/side-1.png',
    });

    // Remove ONLY side view while keeping front and back
    const removeSide = validateProductInput({
      ...updatedBack,
      images: {
        ...updatedBack.images,
        side: null,
      },
    });
    assert.equal(removeSide.ok, true);
    if (!removeSide.ok) return;

    const afterRemoveSide = updateProduct(created.id, removeSide.data, db);
    assert.ok(afterRemoveSide);
    assert.deepEqual(afterRemoveSide.images, {
      front: '/uploads/front-1.png',
      back: '/uploads/back-2.png',
      side: null,
    });

    assert.equal(listPublicProducts(db).length, 2);
    db.close();
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
