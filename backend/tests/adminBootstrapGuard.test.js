import { describe, expect, it, vi } from 'vitest';
import {
  assertLocalDevelopmentTarget,
  lockSuperAdminRole,
  validateBootstrapPassword,
} from '../src/scripts/adminBootstrapGuard.js';

describe('one-time Super Admin bootstrap safeguards', () => {
  it('accepts only a local development database target', () => {
    expect(() => assertLocalDevelopmentTarget({
      NODE_ENV: 'development',
      DB_HOST: '127.0.0.1',
      DB_NAME: 'arz_accessories_v2',
    })).not.toThrow();

    for (const target of [
      { NODE_ENV: 'production', DB_HOST: '127.0.0.1', DB_NAME: 'arz_accessories_v2' },
      { NODE_ENV: 'development', DB_HOST: 'db.example.com', DB_NAME: 'arz_accessories_v2' },
      { NODE_ENV: 'development', DB_HOST: 'localhost', DB_NAME: 'arz_accessories_v2_test' },
      { NODE_ENV: 'development', DB_HOST: 'localhost', DB_NAME: 'arz_accessories_live' },
    ]) {
      expect(() => assertLocalDevelopmentTarget(target)).toThrow();
    }
  });

  it('requires a strong, user-chosen password', () => {
    expect(() => validateBootstrapPassword('secureAdminPass42')).not.toThrow();
    expect(() => validateBootstrapPassword('short1Aa')).toThrow();
    expect(() => validateBootstrapPassword('alllowercase123')).toThrow();
  });

  it('locks the super_admin role and refuses an existing super admin', async () => {
    const conn = { execute: vi.fn() };
    conn.execute.mockResolvedValueOnce([[{ id: 7 }]]);
    conn.execute.mockResolvedValueOnce([[]]);
    await expect(lockSuperAdminRole(conn)).resolves.toBe(7);
    expect(conn.execute.mock.calls[0][0]).toContain('FOR UPDATE');

    conn.execute.mockReset();
    conn.execute.mockResolvedValueOnce([[{ id: 7 }]]);
    conn.execute.mockResolvedValueOnce([[{ id: 22 }]]);
    await expect(lockSuperAdminRole(conn)).rejects.toThrow('Bootstrap is one-time');
  });
});
