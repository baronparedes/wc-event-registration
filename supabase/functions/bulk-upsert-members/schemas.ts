import { z } from '@/shared/validation.ts';

export const rowSchema = z.object({
  row_number: z.number().int().positive(),
  member_id: z.string().trim().min(1, 'member_id is required').max(100),
  first_name: z.string().trim().min(1, 'first_name is required').max(100),
  last_name: z.string().trim().min(1, 'last_name is required').max(100),
  nickname: z.string().trim().min(1, 'nickname is required').max(100),
  email: z.string().trim().max(320).nullable(),
  phone: z.string().trim().max(50).nullable(),
  date_of_birth: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable(),
  role: z.string().trim().min(1, 'role is required').max(100),
  category: z.string().trim().min(1, 'category is required').max(100),
  metadata: z.record(z.string(), z.unknown()).default({}),
});

export const requestSchema = z.object({
  rows: z.array(rowSchema).min(1, 'rows must include at least one item'),
});

export type RequestPayload = z.infer<typeof requestSchema>;
export type InputRow = RequestPayload['rows'][number];
