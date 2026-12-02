import { z } from 'zod';

export const createServiceLayoutSchema = z.object({
  description: z
    .string()
    .trim()
    .min(1, 'Description is required')
    .max(200, 'Description must be 200 characters or less'),
  is_active: z.boolean().default(true),
  metadata: z.record(z.string(), z.unknown()).optional().default({}),
});

export type CreateServiceLayoutInput = z.input<typeof createServiceLayoutSchema>;

export const updateServiceLayoutSchema = z.object({
  description: z
    .string()
    .trim()
    .min(1, 'Description is required')
    .max(200, 'Description must be 200 characters or less')
    .optional(),
  is_active: z.boolean().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export type UpdateServiceLayoutInput = z.input<typeof updateServiceLayoutSchema>;

export const createServiceSeatSchema = z.object({
  layout_id: z.string().uuid('Invalid layout ID'),
  table_number: z.string().trim().min(1, 'Table number is required'),
  area: z.string().trim().optional().nullable(),
  seat_number: z.string().trim().optional().nullable(),
  metadata: z.record(z.string(), z.unknown()).optional().default({}),
});

export type CreateServiceSeatInput = z.input<typeof createServiceSeatSchema>;

export const updateServiceSeatSchema = z.object({
  table_number: z.string().trim().min(1, 'Table number is required').optional(),
  area: z.string().trim().optional().nullable(),
  seat_number: z.string().trim().optional().nullable(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export type UpdateServiceSeatInput = z.input<typeof updateServiceSeatSchema>;

export const createServiceAttendanceSchema = z.object({
  user_id: z.string().uuid('Invalid user ID'),
  rfid: z.string().trim().optional().nullable(),
  service_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Service date must be in YYYY-MM-DD format'),
  time_slot: z.string().trim().min(1, 'Time slot is required'),
  checked_in_at: z.string().datetime().optional(),
  is_walk_in: z.boolean().optional().default(false),
  is_override: z.boolean().optional().default(false),
  is_manual_entry: z.boolean().optional().default(false),
  service_seat_id: z.string().uuid('Invalid seat ID').optional().nullable(),
  metadata: z.record(z.string(), z.unknown()).optional().default({}),
});

export type CreateServiceAttendanceInput = z.input<typeof createServiceAttendanceSchema>;

export const updateServiceAttendanceSchema = z.object({
  rfid: z.string().trim().optional().nullable(),
  service_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Service date must be in YYYY-MM-DD format')
    .optional(),
  time_slot: z.string().trim().min(1, 'Time slot is required').optional(),
  checked_in_at: z.string().datetime().optional(),
  is_walk_in: z.boolean().optional(),
  is_override: z.boolean().optional(),
  is_manual_entry: z.boolean().optional(),
  service_seat_id: z.string().uuid('Invalid seat ID').optional().nullable(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export type UpdateServiceAttendanceInput = z.input<typeof updateServiceAttendanceSchema>;

export const submitServiceExcuseSchema = z
  .object({
    user_id: z.string().uuid('Invalid user ID').optional(),
    member_id: z.string().trim().optional(),
    member_token: z.string().trim().optional(),
    request_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Request date must be in YYYY-MM-DD format')
      .optional(),
    start_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Start date must be in YYYY-MM-DD format')
      .optional(),
    end_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'End date must be in YYYY-MM-DD format')
      .optional(),
    is_long_leave: z.boolean().optional(),
    services: z.array(z.string().trim().min(1)).min(1, 'At least one service slot is required'),
    reason: z
      .string()
      .trim()
      .max(500, 'Reason must be 500 characters or less')
      .optional()
      .nullable(),
    assigned_to_email: z.string().trim().email().optional().nullable(),
  })
  .refine((data) => Boolean(data.user_id || data.member_id || data.member_token), {
    message: 'Either member_token, member_id, or user_id must be provided',
    path: ['member_id'],
  })
  .refine((data) => Boolean(data.request_date || (data.start_date && data.end_date)), {
    message: 'Either request_date or both start_date and end_date must be provided',
    path: ['request_date'],
  });

export type SubmitServiceExcuseInput = z.infer<typeof submitServiceExcuseSchema>;

export const excuseSundayForecastRequestSchema = z.object({
  member_token: z.string().trim().min(1).optional(),
  request_date: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Request date must be in YYYY-MM-DD format')
    .optional(),
});

export type ExcuseSundayForecastRequest = z.infer<typeof excuseSundayForecastRequestSchema>;
