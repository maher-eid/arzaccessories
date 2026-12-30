import { describe, expect, it } from 'vitest';
import { computeStockDisplay } from '../src/utils/stockDisplay.js';
import { detectImageSignature } from '../src/services/image.service.js';
import { slugify } from '../src/utils/slug.js';

describe('Unit — Stock Display Business Rule', () => {
  it('marks quantity 0 as out_of_stock', () => {
    const res = computeStockDisplay({
      quantity: 0,
      trackInventory: true,
      threshold: 3,
      rule: 'greater_than_threshold',
    });
    expect(res.inStock).toBe(false);
    expect(res.status).toBe('out_of_stock');
    expect(res.badge).toBe('out_of_stock');
  });

  it('shows NO stock badge when quantity is between 1 and 3 inclusive', () => {
    for (const qty of [1, 2, 3]) {
      const res = computeStockDisplay({
        quantity: qty,
        trackInventory: true,
        threshold: 3,
        rule: 'greater_than_threshold',
      });
      expect(res.inStock).toBe(true);
      expect(res.status).toBe('in_stock');
      expect(res.badge).toBe('none');
    }
  });

  it('shows low_quantity badge when quantity is greater than 3', () => {
    for (const qty of [4, 5, 25]) {
      const res = computeStockDisplay({
        quantity: qty,
        trackInventory: true,
        threshold: 3,
        rule: 'greater_than_threshold',
      });
      expect(res.inStock).toBe(true);
      expect(res.status).toBe('in_stock');
      expect(res.badge).toBe('low_quantity');
    }
  });

  it('supports configurable reversed rule if admin explicitly changes setting', () => {
    const res = computeStockDisplay({
      quantity: 2,
      trackInventory: true,
      threshold: 3,
      rule: 'less_than_or_equal_threshold',
    });
    expect(res.badge).toBe('low_quantity');
  });
});

describe('Unit — Image Magic Byte Validation', () => {
  it('accepts genuine PNG and JPEG buffers', () => {
    const png = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
    ]);
    const jpg = Buffer.from([
      0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
    ]);
    expect(detectImageSignature(png)).toEqual({ ext: '.png', mime: 'image/png' });
    expect(detectImageSignature(jpg)).toEqual({ ext: '.jpg', mime: 'image/jpeg' });
  });

  it('rejects PHP/JS/EXE/SVG payloads spoofed as images', () => {
    expect(detectImageSignature(Buffer.from('<?php system($_GET["c"]); ?>'))).toBeNull();
    expect(detectImageSignature(Buffer.from('MZ\x90\x00\x03\x00\x00\x00\x04\x00\x00\x00'))).toBeNull();
    expect(detectImageSignature(Buffer.from('<svg onload=alert(1)></svg>'))).toBeNull();
  });
});

describe('Unit — Slug Utility', () => {
  it('generates lowercase ASCII SEO-friendly slugs', () => {
    expect(slugify('Leather MagSafe Case — Pro Max!')).toBe('leather-magsafe-case-pro-max');
    expect(slugify('   ')).toBe('item');
  });
});
