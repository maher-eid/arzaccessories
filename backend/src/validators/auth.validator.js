import { z } from 'zod/v3';

export const adminLoginSchema = z.object({
  email: z.string().trim().email('Valid email is required').max(190).transform((v) => v.toLowerCase()),
  password: z.string().min(1, 'Password is required').max(200),
});

export const adminRefreshSchema = z.object({
  refreshToken: z.string().trim().min(10).max(500).optional(),
});
