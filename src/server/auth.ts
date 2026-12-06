import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { getDb } from './db.ts';

const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

export interface AuthenticatedRequest extends Request {
  ownerEmail?: string;
  sessionTokenHash?: string;
}

function hashPasswordScrypt(password: string, saltHex?: string): string {
  const salt = saltHex ?? crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPasswordScrypt(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (derivedBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(derivedBuf, expectedBuf);
}

function constantTimeCompareStrings(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function hashSessionToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function getAuthStatus(db = getDb()): {
  envPasscodeConfigured: boolean;
  hasClaimedOwner: boolean;
  needsSetup: boolean;
} {
  const envPass = process.env.OWNER_PORTAL_PASSCODE?.trim() ?? '';
  const envPasscodeConfigured = envPass.length > 0;
  const row = db
    .prepare(`SELECT email FROM owner_auth WHERE id = 1`)
    .get() as { email: string } | undefined;
  const hasClaimedOwner = Boolean(row);

  return {
    envPasscodeConfigured,
    hasClaimedOwner,
    needsSetup: !envPasscodeConfigured && !hasClaimedOwner,
  };
}

export function claimInitialOwner(
  emailRaw: string,
  password: string,
  db = getDb(),
): { ok: true; email: string } | { ok: false; status: number; error: string } {
  const status = getAuthStatus(db);
  if (!status.needsSetup) {
    return {
      ok: false,
      status: 409,
      error: 'Owner credentials are already configured.',
    };
  }

  const email = emailRaw.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    return { ok: false, status: 400, error: 'Enter a valid owner email address.' };
  }
  if (password.length < 8 || password.length > 128) {
    return {
      ok: false,
      status: 400,
      error: 'Owner password must be at least 8 characters.',
    };
  }

  const now = new Date().toISOString();
  const passwordHash = hashPasswordScrypt(password);

  try {
    db.prepare(`
      INSERT INTO owner_auth (id, email, password_hash, created_at, updated_at)
      VALUES (1, ?, ?, ?, ?)
    `).run(email, passwordHash, now, now);
    return { ok: true, email };
  } catch {
    return {
      ok: false,
      status: 409,
      error: 'Owner credentials are already configured.',
    };
  }
}

export function verifyOwnerCredentials(
  emailRaw: string,
  password: string,
  db = getDb(),
): { ok: true; email: string } | { ok: false; error: string } {
  const envPass = process.env.OWNER_PORTAL_PASSCODE?.trim() ?? '';
  const email = emailRaw.trim().toLowerCase();

  // Configured server-side passcode always overrides claimed fallback credentials
  if (envPass.length > 0) {
    if (constantTimeCompareStrings(password, envPass)) {
      const configuredRecipient =
        process.env.OWNER_NOTIFICATION_EMAIL?.trim() || email || 'owner@nykteria.studio';
      return { ok: true, email: configuredRecipient };
    }
    return { ok: false, error: 'Invalid owner credentials.' };
  }

  const row = db
    .prepare(`SELECT email, password_hash FROM owner_auth WHERE id = 1`)
    .get() as { email: string; password_hash: string } | undefined;

  if (!row) {
    return { ok: false, error: 'Owner account setup is required first.' };
  }

  if (
    email &&
    row.email.toLowerCase() === email &&
    verifyPasswordScrypt(password, row.password_hash)
  ) {
    return { ok: true, email: row.email };
  }

  return { ok: false, error: 'Invalid owner email or password.' };
}

export function createOwnerSession(email: string, db = getDb()): {
  token: string;
  expiresAt: number;
} {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = hashSessionToken(rawToken);
  const expiresAt = Date.now() + SESSION_TTL_MS;
  const now = new Date().toISOString();

  db.prepare(`DELETE FROM owner_sessions WHERE expires_at < ?`).run(Date.now());
  db.prepare(`
    INSERT INTO owner_sessions (token_hash, email, expires_at, created_at)
    VALUES (?, ?, ?, ?)
  `).run(tokenHash, email, expiresAt, now);

  return { token: rawToken, expiresAt };
}

export function verifyBearerSession(
  rawToken: string,
  db = getDb(),
): { valid: true; email: string; tokenHash: string } | { valid: false } {
  if (!rawToken || rawToken.length < 32) return { valid: false };
  const tokenHash = hashSessionToken(rawToken);
  const row = db
    .prepare(`SELECT email, expires_at FROM owner_sessions WHERE token_hash = ?`)
    .get(tokenHash) as { email: string; expires_at: number } | undefined;

  if (!row) return { valid: false };
  if (Number(row.expires_at) <= Date.now()) {
    db.prepare(`DELETE FROM owner_sessions WHERE token_hash = ?`).run(tokenHash);
    return { valid: false };
  }
  return { valid: true, email: String(row.email), tokenHash };
}

export function revokeOwnerSession(tokenHash: string, db = getDb()): void {
  db.prepare(`DELETE FROM owner_sessions WHERE token_hash = ?`).run(tokenHash);
}

export function requireOwnerAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Owner authentication required.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  const verified = verifyBearerSession(token);
  if (!verified.valid) {
    res.status(401).json({ error: 'Invalid or expired owner session.' });
    return;
  }

  req.ownerEmail = verified.email;
  req.sessionTokenHash = verified.tokenHash;
  next();
}
