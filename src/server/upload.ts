import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { detectImageMagicMime } from './validation.ts';

export const UPLOAD_DIR = path.resolve(process.cwd(), 'data', 'uploads');
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

export function ensureUploadDir(): void {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

export function saveUploadedImage(rawPayload: {
  dataUrl?: unknown;
  dataBase64?: unknown;
}):
  | { ok: true; url: string; mime: string; sizeBytes: number }
  | { ok: false; status: number; error: string } {
  ensureUploadDir();

  let base64Input = '';
  if (typeof rawPayload.dataBase64 === 'string' && rawPayload.dataBase64.trim()) {
    base64Input = rawPayload.dataBase64.trim();
  } else if (typeof rawPayload.dataUrl === 'string' && rawPayload.dataUrl.trim()) {
    const raw = rawPayload.dataUrl.trim();
    const commaIdx = raw.indexOf(',');
    base64Input = commaIdx !== -1 ? raw.slice(commaIdx + 1) : raw;
  } else {
    return { ok: false, status: 400, error: 'Image file data is required.' };
  }

  // Approximate decoded size check before allocating huge buffers
  const approxBytes = Math.floor((base64Input.length * 3) / 4);
  if (approxBytes <= 0 || approxBytes > MAX_UPLOAD_BYTES + 1024) {
    return {
      ok: false,
      status: 413,
      error: 'Uploaded image exceeds the 5 MB limit.',
    };
  }

  const buffer = Buffer.from(base64Input, 'base64');
  if (buffer.length === 0) {
    return { ok: false, status: 400, error: 'Decoded image file is empty.' };
  }
  if (buffer.length > MAX_UPLOAD_BYTES) {
    return {
      ok: false,
      status: 413,
      error: 'Uploaded image exceeds the 5 MB limit.',
    };
  }

  const detected = detectImageMagicMime(buffer);
  if (!detected) {
    return {
      ok: false,
      status: 400,
      error: 'Unsupported image format. Upload a valid JPEG, PNG, or WebP file.',
    };
  }

  const filename = `${crypto.randomUUID()}${detected.ext}`;
  const targetPath = path.resolve(UPLOAD_DIR, filename);

  if (!targetPath.startsWith(UPLOAD_DIR + path.sep)) {
    return { ok: false, status: 400, error: 'Invalid upload destination path.' };
  }

  fs.writeFileSync(targetPath, buffer);

  return {
    ok: true,
    url: `/uploads/${filename}`,
    mime: detected.mime,
    sizeBytes: buffer.length,
  };
}

export function resolveUploadFile(filename: string): {
  filePath: string;
  mime: string;
} | null {
  if (!/^[a-zA-Z0-9-]+\.(jpg|png|webp)$/.test(filename)) {
    return null;
  }
  const resolved = path.resolve(UPLOAD_DIR, filename);
  if (!resolved.startsWith(UPLOAD_DIR + path.sep)) {
    return null;
  }
  if (!fs.existsSync(resolved)) {
    return null;
  }
  const ext = path.extname(filename).toLowerCase();
  const mime =
    ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
  return { filePath: resolved, mime };
}
