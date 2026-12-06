import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  claimInitialOwner,
  createOwnerSession,
  getAuthStatus,
  requireOwnerAuth,
  revokeOwnerSession,
  verifyOwnerCredentials,
} from './src/server/auth.ts';
import type { AuthenticatedRequest } from './src/server/auth.ts';
import {
  createOrderTransaction,
  createProduct,
  deleteProductSafely,
  generateUniqueOrderId,
  getDb,
  getOrderById,
  listAllProductsAdmin,
  listOrdersAdmin,
  listPublicProducts,
  updateProduct,
} from './src/server/db.ts';
import {
  getEmailDiagnostics,
  sendDiagnosticTestEmail,
  sendOrderNotification,
} from './src/server/email.ts';
import {
  ensureUploadDir,
  resolveUploadFile,
  saveUploadedImage,
} from './src/server/upload.ts';
import {
  computeVerifiedOrderTotals,
  resolvePaymentStatus,
  validateOrderInput,
  validateProductInput,
} from './src/server/validation.ts';
import type { ProductRecord } from './src/server/validation.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  getDb();
  ensureUploadDir();

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '8mb' }));

  // Baseline API security header
  app.use('/api', (_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  // Public Health & Storefront Catalogue
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, timestamp: new Date().toISOString() });
  });

  app.get('/api/products', (_req, res) => {
    const products = listPublicProducts();
    res.json({ products });
  });

  // Serve verified uploaded product images
  app.get('/uploads/:filename', (req, res) => {
    const resolved = resolveUploadFile(String(req.params.filename || ''));
    if (!resolved) {
      res.status(404).json({ error: 'Image not found.' });
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Type', resolved.mime);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    fs.createReadStream(resolved.filePath).pipe(res);
  });

  // Public Order Creation & Server-Side Total / Email Dispatch
  app.post('/api/orders', async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const validation = validateOrderInput(body);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const input = validation.data;
    const allProducts = listAllProductsAdmin();
    const productMap = new Map<string, ProductRecord>();
    for (const prod of allProducts) {
      productMap.set(prod.id, prod);
    }

    const verified = computeVerifiedOrderTotals(input.items, productMap);
    if (!verified.ok) {
      res.status(400).json({ error: verified.error });
      return;
    }

    const orderId = generateUniqueOrderId();
    const paymentStatus = resolvePaymentStatus(
      input.paymentMethod,
      input.isTestOrder,
    );

    const createdOrder = createOrderTransaction({
      orderId,
      isTestOrder: input.isTestOrder,
      customerName: input.customerName,
      customerEmail: input.customerEmail,
      customerPhone: input.customerPhone,
      deliveryAddress: input.deliveryAddress,
      paymentMethod: input.paymentMethod,
      paymentStatus,
      totalInr: verified.totalInr,
      lines: verified.lines,
    });

    const emailNotification = await sendOrderNotification(createdOrder, false);
    const updatedOrder = getOrderById(createdOrder.id) ?? createdOrder;

    res.status(201).json({
      order: {
        id: updatedOrder.id,
        isTestOrder: updatedOrder.isTestOrder,
        customerName: updatedOrder.customerName,
        customerEmail: updatedOrder.customerEmail,
        paymentMethod: updatedOrder.paymentMethod,
        paymentStatus: updatedOrder.paymentStatus,
        totalInr: updatedOrder.totalInr,
        emailStatus: updatedOrder.emailStatus,
        createdAt: updatedOrder.createdAt,
        items: updatedOrder.items,
      },
      emailNotification: {
        status: emailNotification.status,
        message: emailNotification.message,
      },
    });
  });

  // Owner Authentication Endpoints
  app.get('/api/admin/auth-status', (_req, res) => {
    res.json(getAuthStatus());
  });

  app.post('/api/admin/setup', (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const email = typeof body.email === 'string' ? body.email : '';
    const password = typeof body.password === 'string' ? body.password : '';

    const claimed = claimInitialOwner(email, password);
    if (!claimed.ok) {
      res.status(claimed.status).json({ error: claimed.error });
      return;
    }

    const session = createOwnerSession(claimed.email);
    res.status(201).json({
      token: session.token,
      expiresAt: session.expiresAt,
      email: claimed.email,
    });
  });

  app.post('/api/admin/login', (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const email = typeof body.email === 'string' ? body.email : '';
    const password = typeof body.password === 'string' ? body.password : '';

    const check = verifyOwnerCredentials(email, password);
    if (!check.ok) {
      res.status(401).json({ error: check.error });
      return;
    }

    const session = createOwnerSession(check.email);
    res.json({
      token: session.token,
      expiresAt: session.expiresAt,
      email: check.email,
    });
  });

  app.post(
    '/api/admin/logout',
    requireOwnerAuth,
    (req: AuthenticatedRequest, res) => {
      if (req.sessionTokenHash) {
        revokeOwnerSession(req.sessionTokenHash);
      }
      res.json({ ok: true });
    },
  );

  // Protected Owner Portal Product CRUD
  app.get('/api/admin/products', requireOwnerAuth, (_req, res) => {
    res.json({ products: listAllProductsAdmin() });
  });

  app.post('/api/admin/products', requireOwnerAuth, (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const validation = validateProductInput(body);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const product = createProduct(validation.data);
    res.status(201).json({ product });
  });

  app.put('/api/admin/products/:id', requireOwnerAuth, (req, res) => {
    const id = String(req.params.id || '').trim();
    const body = (req.body ?? {}) as Record<string, unknown>;
    const validation = validateProductInput(body);
    if (!validation.ok) {
      res.status(400).json({ error: validation.error });
      return;
    }

    const updated = updateProduct(id, validation.data);
    if (!updated) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }

    res.json({ product: updated });
  });

  app.delete('/api/admin/products/:id', requireOwnerAuth, (req, res) => {
    const id = String(req.params.id || '').trim();
    const deleted = deleteProductSafely(id);
    if (!deleted) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    res.json({ ok: true, deletedId: id });
  });

  // Protected Owner Image Upload
  app.post('/api/admin/upload', requireOwnerAuth, (req, res) => {
    const body = (req.body ?? {}) as { dataUrl?: unknown; dataBase64?: unknown };
    const saved = saveUploadedImage(body);
    if (!saved.ok) {
      res.status(saved.status).json({ error: saved.error });
      return;
    }
    res.status(201).json({
      url: saved.url,
      mime: saved.mime,
      sizeBytes: saved.sizeBytes,
    });
  });

  // Protected Owner Orders & Email Diagnostics
  app.get('/api/admin/orders', requireOwnerAuth, (_req, res) => {
    res.json({ orders: listOrdersAdmin() });
  });

  app.post(
    '/api/admin/orders/:id/retry-email',
    requireOwnerAuth,
    async (req, res) => {
      const orderId = String(req.params.id || '').trim();
      const order = getOrderById(orderId);
      if (!order) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      if (order.emailStatus === 'sent') {
        res.status(409).json({
          error: 'Notification email has already been delivered for this order.',
        });
        return;
      }

      const result = await sendOrderNotification(order, true);
      const updated = getOrderById(order.id) ?? order;
      res.json({ order: updated, emailNotification: result });
    },
  );

  app.get('/api/admin/email-status', requireOwnerAuth, (_req, res) => {
    res.json(getEmailDiagnostics());
  });

  app.post('/api/admin/email-test', requireOwnerAuth, async (_req, res) => {
    const result = await sendDiagnosticTestEmail();
    const statusCode = result.status === 'sent' ? 200 : 200;
    res.status(statusCode).json(result);
  });

  // Return clean 404 JSON for unmatched /api routes before SPA fallback
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  // Mount Vite middleware in development or static dist in production
  const isProduction = process.env.NODE_ENV === 'production';
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`NYKTERIA server active on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
