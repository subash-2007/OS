import { z } from 'zod';

const EMPTY_MARKERS = new Set(['', 'null', 'none', 'n/a', 'na', 'tbd', 'unknown']);

/**
 * Normalizes optional date strings:
 * - null, undefined, or explicit empty/N/A markers -> null (no date invented)
 * - valid parseable date string -> ISO date (YYYY-MM-DD)
 * - unparseable garbage -> rejected by Zod
 */
export const optionalDateStringSchema = z.preprocess(
  (val) => {
    if (val === null || val === undefined) return null;
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (EMPTY_MARKERS.has(trimmed.toLowerCase())) return null;
      return trimmed;
    }
    return val;
  },
  z
    .string()
    .refine((s) => !Number.isNaN(Date.parse(s)), {
      message: 'Invalid date format; expected ISO date string or null',
    })
    .transform((s) => new Date(s).toISOString().slice(0, 10))
    .nullable()
    .optional()
);

/**
 * Optional nullable string that treats explicit empty strings/null as null.
 */
export const optionalNullableStringSchema = z.preprocess(
  (val) => {
    if (val === null || val === undefined) return null;
    if (typeof val === 'string') {
      const trimmed = val.trim();
      return trimmed.length === 0 ? null : trimmed;
    }
    return val;
  },
  z.string().nullable().optional()
);

/**
 * Optional 0-100 score that handles null/undefined cleanly with default 50,
 * while rejecting out-of-range or non-numeric garbage.
 */
export const score0To100Schema = z.preprocess(
  (val) => (val === null || val === undefined || val === '' ? undefined : val),
  z.number().min(0).max(100).default(50)
);
