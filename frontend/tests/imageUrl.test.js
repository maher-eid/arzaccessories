import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveImageUrl } from '../src/utils/imageUrl.js';

const apiOrigin = 'https://api.example.test/';

test('preserves absolute HTTP and HTTPS image URLs exactly', () => {
  for (const url of [
    'https://images.example.test/products/image.png',
    'http://images.example.test/categories/image.png',
    'HTTPS://images.example.test/banners/image.png',
  ]) {
    assert.equal(resolveImageUrl(url, apiOrigin), url);
  }
});

test('resolves relative image paths against the API origin', () => {
  assert.equal(
    resolveImageUrl('/products/image.png', apiOrigin),
    'https://api.example.test/products/image.png'
  );
  assert.equal(
    resolveImageUrl('products/image.png', apiOrigin),
    'https://api.example.test/products/image.png'
  );
});

test('keeps legacy upload paths on the existing local fallback', () => {
  assert.equal(
    resolveImageUrl('/uploads/products/legacy.png', apiOrigin),
    'https://api.example.test/uploads/products/legacy.png'
  );
  assert.equal(
    resolveImageUrl('/uploads/products/legacy.png'),
    '/uploads/products/legacy.png'
  );
});

test('handles empty values and browser-managed image URLs safely', () => {
  for (const value of [null, undefined, '']) {
    assert.equal(resolveImageUrl(value, apiOrigin), '');
  }

  for (const url of [
    'blob:https://app.example.test/preview',
    'data:image/png;base64,abc',
    '//images.example.test/products/image.png',
  ]) {
    assert.equal(resolveImageUrl(url, apiOrigin), url);
  }
});
