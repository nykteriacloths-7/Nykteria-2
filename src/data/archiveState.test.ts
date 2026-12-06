import test from 'node:test';
import assert from 'node:assert/strict';
import { COLLECTION_PRODUCTS } from './collection';
import {
  addArchiveEntry,
  calculateArchiveTotalInr,
  countArchiveEntries,
  removeArchiveEntry,
  updateArchiveEntryQuantity,
} from './archiveState';

test('archive cart state adds, increments, updates, and removes cleanly', () => {
  const tee = COLLECTION_PRODUCTS[0];
  const hoodie = COLLECTION_PRODUCTS[1];

  let cart = addArchiveEntry([], tee, 'l');
  assert.equal(countArchiveEntries(cart), 1);
  assert.equal(cart[0].size, 'L');
  assert.equal(calculateArchiveTotalInr(cart), 899);

  cart = addArchiveEntry(cart, tee, 'L');
  assert.equal(countArchiveEntries(cart), 2);
  assert.equal(calculateArchiveTotalInr(cart), 1798);

  cart = addArchiveEntry(cart, hoodie, 'M');
  assert.equal(countArchiveEntries(cart), 3);
  assert.equal(calculateArchiveTotalInr(cart), 2797);

  cart = updateArchiveEntryQuantity(cart, tee.id, 'L', -1);
  assert.equal(countArchiveEntries(cart), 2);
  assert.equal(calculateArchiveTotalInr(cart), 1898);

  cart = removeArchiveEntry(cart, tee.id, 'L');
  assert.equal(countArchiveEntries(cart), 1);
  assert.equal(calculateArchiveTotalInr(cart), 999);
});
