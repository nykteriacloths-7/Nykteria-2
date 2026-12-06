import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  ProductCategoryKey,
  ProductInput,
  ProductRecord,
  ProductStatus,
  VerifiedOrderLine,
} from './validation.ts';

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

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_PATH = path.resolve(DATA_DIR, 'nykteria.db');

let dbInstance: DatabaseSync | null = null;

function mapProductRow(row: Record<string, unknown>): ProductRecord {
  let parsedSizes: string[] = ['S', 'M', 'L', 'XL'];
  try {
    const raw = JSON.parse(String(row.sizes_json ?? '[]'));
    if (Array.isArray(raw) && raw.length > 0) {
      parsedSizes = raw.map(String);
    }
  } catch {
    parsedSizes = ['S', 'M', 'L', 'XL'];
  }

  const front = String(row.image_src);
  const back =
    typeof row.image_back_src === 'string' && row.image_back_src.trim().length > 0
      ? row.image_back_src.trim()
      : null;
  const side =
    typeof row.image_side_src === 'string' && row.image_side_src.trim().length > 0
      ? row.image_side_src.trim()
      : null;

  return {
    id: String(row.id),
    sortOrder: Number(row.sort_order),
    index: String(row.item_index),
    name: String(row.name),
    category: String(row.category) as ProductCategoryKey,
    categoryLabel: String(row.category_label),
    edition: String(row.edition),
    priceInr: Number(row.price_inr),
    fabricWeightGsm: Number(row.fabric_weight_gsm),
    composition: String(row.composition),
    weaveStructure: String(row.weave_structure),
    silhouetteNote: String(row.silhouette_note),
    imageSrc: front,
    images: {
      front,
      back,
      side,
    },
    imageAlt: String(row.image_alt),
    sizes: parsedSizes,
    status: String(row.status) as ProductStatus,
    stockCount: Number(row.stock_count),
    isFeatured: Number(row.is_featured) === 1,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function getDb(customPath?: string): DatabaseSync {
  if (dbInstance && !customPath) return dbInstance;

  const targetPath = customPath ?? DB_PATH;
  fs.mkdirSync(path.dirname(targetPath), { recursive: true });

  const db = new DatabaseSync(targetPath);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS owner_auth (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      email TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS owner_sessions (
      token_hash TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS products (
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
      image_back_src TEXT,
      image_side_src TEXT,
      image_alt TEXT NOT NULL,
      sizes_json TEXT NOT NULL,
      status TEXT NOT NULL,
      stock_count INTEGER NOT NULL DEFAULT 10,
      is_featured INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      is_test_order INTEGER NOT NULL DEFAULT 0,
      customer_name TEXT NOT NULL,
      customer_email TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      delivery_address TEXT NOT NULL,
      payment_method TEXT NOT NULL,
      payment_status TEXT NOT NULL,
      total_inr INTEGER NOT NULL,
      email_status TEXT NOT NULL DEFAULT 'pending',
      email_provider_id TEXT,
      email_error TEXT,
      email_attempts INTEGER NOT NULL DEFAULT 0,
      email_sent_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
      product_id TEXT REFERENCES products(id) ON DELETE SET NULL,
      product_name TEXT NOT NULL,
      product_image_src TEXT NOT NULL,
      selected_size TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      unit_price_inr INTEGER NOT NULL,
      line_total_inr INTEGER NOT NULL
    );
  `);

  ensureProductImageViewColumns(db);
  seedInitialProductsIfEmpty(db);

  if (!customPath) {
    dbInstance = db;
  }
  return db;
}

function ensureProductImageViewColumns(db: DatabaseSync): void {
  const columns = db
    .prepare(`PRAGMA table_info(products)`)
    .all() as Array<{ name?: unknown }>;
  const names = new Set(columns.map((c) => String(c.name ?? '')));
  if (!names.has('image_back_src')) {
    db.exec(`ALTER TABLE products ADD COLUMN image_back_src TEXT;`);
  }
  if (!names.has('image_side_src')) {
    db.exec(`ALTER TABLE products ADD COLUMN image_side_src TEXT;`);
  }
}

function seedInitialProductsIfEmpty(db: DatabaseSync): void {
  const row = db.prepare('SELECT COUNT(*) AS cnt FROM products').get() as {
    cnt: number;
  };
  if (row && Number(row.cnt) > 0) return;

  const now = new Date().toISOString();
  const insert = db.prepare(`
    INSERT INTO products (
      id, sort_order, item_index, name, category, category_label, edition,
      price_inr, fabric_weight_gsm, composition, weave_structure, silhouette_note,
      image_src, image_alt, sizes_json, status, stock_count, is_featured,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  insert.run(
    'nykt-tee-01',
    1,
    '01',
    'NYKTERIA Oversized T-shirt',
    'tops',
    'Heavyweight Jersey',
    'Chapter I · Drop 01',
    899,
    320,
    '100% Combed Ring-Spun Cotton',
    'Compact Single-Jersey Knit',
    'Architectural boxy cut with dropped shoulders, dense ribbed collar binding, and deep matte carbon dye engineered to hold structure.',
    '/src/assets/images/nykteria_study_layering_1796487401107.jpg',
    'NYKTERIA Oversized T-shirt heavyweight matte-black cotton textile drape in dark studio lighting',
    JSON.stringify(['S', 'M', 'L', 'XL']),
    'Available',
    25,
    0,
    now,
    now,
  );

  insert.run(
    'nykt-hoodie-02',
    2,
    '02',
    'Fallen Angel — Dark Discipline Hoodie',
    'outerwear',
    'Heavyweight Fleece',
    'Chapter I · Flagship',
    999,
    520,
    '100% Double-Faced Combed Cotton',
    'High-Density French Terry Fleece',
    'Sculpted oversized silhouette in heavyweight matte-black cotton with double-lined storm hood, structured shoulder drape, and clean tonal finish.',
    '/src/assets/images/nykteria_featured_silhouette_1796487400384.jpg',
    'Fallen Angel — Dark Discipline Hoodie in matte-black heavyweight cotton photographed in a dark studio',
    JSON.stringify(['S', 'M', 'L', 'XL']),
    'Available',
    25,
    1,
    now,
    now,
  );
}

export function listPublicProducts(db = getDb()): ProductRecord[] {
  const rows = db
    .prepare(
      `SELECT * FROM products WHERE status IN ('Available', 'Coming Soon') ORDER BY sort_order ASC, created_at ASC`,
    )
    .all() as Record<string, unknown>[];
  return rows.map(mapProductRow);
}

export function listAllProductsAdmin(db = getDb()): ProductRecord[] {
  const rows = db
    .prepare(`SELECT * FROM products ORDER BY sort_order ASC, created_at ASC`)
    .all() as Record<string, unknown>[];
  return rows.map(mapProductRow);
}

export function getProductById(id: string, db = getDb()): ProductRecord | null {
  const row = db
    .prepare(`SELECT * FROM products WHERE id = ?`)
    .get(id) as Record<string, unknown> | undefined;
  return row ? mapProductRow(row) : null;
}

export function createProduct(input: ProductInput, db = getDb()): ProductRecord {
  const countRow = db
    .prepare(`SELECT COALESCE(MAX(sort_order), 0) AS max_sort, COUNT(*) AS cnt FROM products`)
    .get() as { max_sort: number; cnt: number };

  const sortOrder = Number(countRow.max_sort) + 1;
  const itemIndex = String(Number(countRow.cnt) + 1).padStart(2, '0');
  const slug = input.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 24);
  const id = `nykt-${slug || 'piece'}-${crypto.randomBytes(3).toString('hex')}`;
  const now = new Date().toISOString();

  if (input.isFeatured) {
    db.prepare(`UPDATE products SET is_featured = 0 WHERE is_featured = 1`).run();
  }

  db.prepare(`
    INSERT INTO products (
      id, sort_order, item_index, name, category, category_label, edition,
      price_inr, fabric_weight_gsm, composition, weave_structure, silhouette_note,
      image_src, image_back_src, image_side_src, image_alt, sizes_json, status, stock_count, is_featured,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    sortOrder,
    itemIndex,
    input.name,
    input.category,
    input.categoryLabel,
    input.edition,
    input.priceInr,
    input.fabricWeightGsm,
    input.composition,
    input.weaveStructure,
    input.silhouetteNote,
    input.images.front,
    input.images.back,
    input.images.side,
    input.imageAlt,
    JSON.stringify(input.sizes),
    input.status,
    input.stockCount,
    input.isFeatured ? 1 : 0,
    now,
    now,
  );

  return getProductById(id, db)!;
}

export function updateProduct(
  id: string,
  input: ProductInput,
  db = getDb(),
): ProductRecord | null {
  const existing = getProductById(id, db);
  if (!existing) return null;

  const now = new Date().toISOString();
  if (input.isFeatured) {
    db.prepare(`UPDATE products SET is_featured = 0 WHERE id != ?`).run(id);
  }

  db.prepare(`
    UPDATE products SET
      name = ?,
      category = ?,
      category_label = ?,
      edition = ?,
      price_inr = ?,
      fabric_weight_gsm = ?,
      composition = ?,
      weave_structure = ?,
      silhouette_note = ?,
      image_src = ?,
      image_back_src = ?,
      image_side_src = ?,
      image_alt = ?,
      sizes_json = ?,
      status = ?,
      stock_count = ?,
      is_featured = ?,
      updated_at = ?
    WHERE id = ?
  `).run(
    input.name,
    input.category,
    input.categoryLabel,
    input.edition,
    input.priceInr,
    input.fabricWeightGsm,
    input.composition,
    input.weaveStructure,
    input.silhouetteNote,
    input.images.front,
    input.images.back,
    input.images.side,
    input.imageAlt,
    JSON.stringify(input.sizes),
    input.status,
    input.stockCount,
    input.isFeatured ? 1 : 0,
    now,
    id,
  );

  return getProductById(id, db);
}

export function deleteProductSafely(id: string, db = getDb()): boolean {
  const existing = getProductById(id, db);
  if (!existing) return false;

  // order_items keeps product_name, price, image snapshot with ON DELETE SET NULL
  const res = db.prepare(`DELETE FROM products WHERE id = ?`).run(id);
  return Number(res.changes) > 0;
}

export function generateUniqueOrderId(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  const d = String(now.getUTCDate()).padStart(2, '0');
  const suffix = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `NYK-${y}${m}${d}-${suffix}`;
}

export function createOrderTransaction(
  params: {
    orderId: string;
    isTestOrder: boolean;
    customerName: string;
    customerEmail: string;
    customerPhone: string;
    deliveryAddress: string;
    paymentMethod: string;
    paymentStatus: string;
    totalInr: number;
    lines: VerifiedOrderLine[];
  },
  db = getDb(),
): OrderRecord {
  const now = new Date().toISOString();

  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(`
      INSERT INTO orders (
        id, is_test_order, customer_name, customer_email, customer_phone,
        delivery_address, payment_method, payment_status, total_inr,
        email_status, email_attempts, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 0, ?)
    `).run(
      params.orderId,
      params.isTestOrder ? 1 : 0,
      params.customerName,
      params.customerEmail,
      params.customerPhone,
      params.deliveryAddress,
      params.paymentMethod,
      params.paymentStatus,
      params.totalInr,
      now,
    );

    const insertItem = db.prepare(`
      INSERT INTO order_items (
        order_id, product_id, product_name, product_image_src,
        selected_size, quantity, unit_price_inr, line_total_inr
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    for (const line of params.lines) {
      insertItem.run(
        params.orderId,
        line.productId,
        line.productName,
        line.productImageSrc,
        line.selectedSize,
        line.quantity,
        line.unitPriceInr,
        line.lineTotalInr,
      );
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return getOrderById(params.orderId, db)!;
}

function hydrateOrderRows(
  orderRows: Record<string, unknown>[],
  db: DatabaseSync,
): OrderRecord[] {
  const itemStmt = db.prepare(`SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC`);
  return orderRows.map((row) => {
    const orderId = String(row.id);
    const itemsRaw = itemStmt.all(orderId) as Record<string, unknown>[];
    const items: OrderLineSnapshot[] = itemsRaw.map((ir) => ({
      id: Number(ir.id),
      orderId: String(ir.order_id),
      productId: ir.product_id === null ? null : String(ir.product_id),
      productName: String(ir.product_name),
      productImageSrc: String(ir.product_image_src),
      selectedSize: String(ir.selected_size),
      quantity: Number(ir.quantity),
      unitPriceInr: Number(ir.unit_price_inr),
      lineTotalInr: Number(ir.line_total_inr),
    }));

    return {
      id: orderId,
      isTestOrder: Number(row.is_test_order) === 1,
      customerName: String(row.customer_name),
      customerEmail: String(row.customer_email),
      customerPhone: String(row.customer_phone),
      deliveryAddress: String(row.delivery_address),
      paymentMethod: String(row.payment_method),
      paymentStatus: String(row.payment_status),
      totalInr: Number(row.total_inr),
      emailStatus: String(row.email_status) as OrderRecord['emailStatus'],
      emailProviderId:
        row.email_provider_id === null ? null : String(row.email_provider_id),
      emailError: row.email_error === null ? null : String(row.email_error),
      emailAttempts: Number(row.email_attempts),
      emailSentAt: row.email_sent_at === null ? null : String(row.email_sent_at),
      createdAt: String(row.created_at),
      items,
    };
  });
}

export function getOrderById(orderId: string, db = getDb()): OrderRecord | null {
  const row = db
    .prepare(`SELECT * FROM orders WHERE id = ?`)
    .get(orderId) as Record<string, unknown> | undefined;
  if (!row) return null;
  return hydrateOrderRows([row], db)[0] ?? null;
}

export function listOrdersAdmin(db = getDb()): OrderRecord[] {
  const rows = db
    .prepare(`SELECT * FROM orders ORDER BY created_at DESC LIMIT 100`)
    .all() as Record<string, unknown>[];
  return hydrateOrderRows(rows, db);
}

export function updateOrderEmailStatus(
  orderId: string,
  status: 'sent' | 'failed' | 'unconfigured',
  providerId: string | null,
  errorMsg: string | null,
  db = getDb(),
): void {
  const sentAt = status === 'sent' ? new Date().toISOString() : null;
  db.prepare(`
    UPDATE orders SET
      email_status = ?,
      email_provider_id = COALESCE(?, email_provider_id),
      email_error = ?,
      email_attempts = email_attempts + 1,
      email_sent_at = COALESCE(?, email_sent_at)
    WHERE id = ?
  `).run(status, providerId, errorMsg, sentAt, orderId);
}
