import type { ArchiveProduct } from './collection';

export interface ArchiveEntryItem {
  product: ArchiveProduct;
  size: string;
  quantity: number;
}

export function addArchiveEntry(
  entries: readonly ArchiveEntryItem[],
  product: ArchiveProduct,
  size: string,
): ArchiveEntryItem[] {
  const cleanSize = size.trim().toUpperCase();
  const existingIdx = entries.findIndex(
    (entry) => entry.product.id === product.id && entry.size === cleanSize,
  );
  if (existingIdx === -1) {
    return [...entries, { product, size: cleanSize, quantity: 1 }];
  }
  return entries.map((entry, idx) =>
    idx === existingIdx
      ? { ...entry, quantity: Math.min(20, entry.quantity + 1) }
      : entry,
  );
}

export function updateArchiveEntryQuantity(
  entries: readonly ArchiveEntryItem[],
  productId: string,
  size: string,
  delta: number,
): ArchiveEntryItem[] {
  const cleanSize = size.trim().toUpperCase();
  const next: ArchiveEntryItem[] = [];
  for (const entry of entries) {
    if (entry.product.id === productId && entry.size === cleanSize) {
      const updatedQty = Math.min(20, entry.quantity + delta);
      if (updatedQty > 0) {
        next.push({ ...entry, quantity: updatedQty });
      }
    } else {
      next.push(entry);
    }
  }
  return next;
}

export function removeArchiveEntry(
  entries: readonly ArchiveEntryItem[],
  productId: string,
  size: string,
): ArchiveEntryItem[] {
  const cleanSize = size.trim().toUpperCase();
  return entries.filter(
    (entry) => !(entry.product.id === productId && entry.size === cleanSize),
  );
}

export function countArchiveEntries(
  entries: readonly ArchiveEntryItem[],
): number {
  return entries.reduce((sum, entry) => sum + entry.quantity, 0);
}

export function calculateArchiveTotalInr(
  entries: readonly ArchiveEntryItem[],
): number {
  return entries.reduce(
    (sum, entry) => sum + entry.product.priceInr * entry.quantity,
    0,
  );
}
